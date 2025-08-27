const express = require('express');
const db = require('../db/connection');
const ollamaService = require('../services/ollamaService');
const { authenticateToken } = require('../middleware/auth');
const containerManager = require('../utils/containerLogic');
const experienceService = require('../services/experienceService');
const characterClassService = require('../services/characterClassService');
const durabilityService = require('../services/durabilityService');

const router = express.Router();

router.get('/player', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    // Get level information
    const levelInfo = await experienceService.getPlayerLevelInfo(result.rows[0].id);
    
    res.json({
      ...result.rows[0],
      levelInfo
    });
  } catch (error) {
    console.error('Get player error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/location/:id?', authenticateToken, async (req, res) => {
  try {
    let locationId = req.params.id;
    
    if (!locationId) {
      const playerResult = await db.query(
        'SELECT current_location_id FROM players WHERE user_id = $1',
        [req.user.userId]
      );
      
      if (playerResult.rows.length === 0) {
        return res.status(404).json({ error: 'Player not found' });
      }
      
      locationId = playerResult.rows[0].current_location_id;
    }

    const locationResult = await db.query(
      'SELECT * FROM locations WHERE id = $1',
      [locationId]
    );

    if (locationResult.rows.length === 0) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const npcsResult = await db.query(
      'SELECT * FROM npcs WHERE location_id = $1',
      [locationId]
    );

    // Get traditional game objects (non-items)
    const objectsResult = await db.query(
      'SELECT * FROM game_objects WHERE location_id = $1',
      [locationId]
    );
    
    // Get item instances on the ground in this location
    const itemsResult = await db.query(`
      SELECT 
        ii.id as instance_id,
        ii.quantity,
        ii.condition_durability,
        ii.custom_properties,
        i.*
      FROM item_instances ii
      JOIN items i ON ii.item_id = i.id
      WHERE ii.location_id = $1
    `, [locationId]);
    
    // Convert item instances to objects format for compatibility
    const itemObjects = itemsResult.rows.map(item => ({
      id: item.instance_id,
      name: item.name,
      description: `${item.description}${item.quantity > 1 ? ` (x${item.quantity})` : ''}`,
      type: 'item',
      location_id: locationId,
      owner_player_id: null,
      properties: {
        item_id: item.id,
        rarity: item.rarity,
        can_pickup: true,
        category: item.category,
        item_type: item.type,
        weight: item.weight,
        value: item.value
      },
      is_interactive: true,
      generated_by_ai: item.generated_by_ai
    }));
    
    // Combine traditional objects with item instances
    const allObjects = [...objectsResult.rows, ...itemObjects];

    const playersResult = await db.query(
      'SELECT p.id, p.name, p.level, u.username FROM players p JOIN users u ON p.user_id = u.id WHERE p.current_location_id = $1 AND p.is_online = TRUE AND p.user_id != $2',
      [locationId, req.user.userId]
    );

    res.json({
      location: locationResult.rows[0],
      npcs: npcsResult.rows,
      objects: allObjects,
      otherPlayers: playersResult.rows
    });
  } catch (error) {
    console.error('Get location error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/generate/location', authenticateToken, async (req, res) => {
  try {
    const { theme = 'dungeon' } = req.body;
    
    // Get player's current location to connect the new area
    const playerResult = await db.query(
      'SELECT p.level, p.current_location_id, l.coordinates_x, l.coordinates_y, l.coordinates_z, l.connections FROM players p JOIN locations l ON p.current_location_id = l.id WHERE p.user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player location not found' });
    }

    const playerLevel = playerResult.rows[0].level || 1;
    const currentLocationId = playerResult.rows[0].current_location_id;
    const currentLocation = playerResult.rows[0];

    const aiResult = await ollamaService.generateLocation(playerLevel, theme);
    
    if (!aiResult.success) {
      return res.status(500).json({ error: 'Failed to generate location', details: aiResult.error });
    }

    const location = aiResult.location;
    
    // Choose a random direction for the new connection
    const availableDirections = ['north', 'south', 'east', 'west'];
    const currentConnections = currentLocation.connections || {};
    const usedDirections = Object.keys(currentConnections);
    const freeDirections = availableDirections.filter(dir => !usedDirections.includes(dir));
    
    if (freeDirections.length === 0) {
      return res.status(400).json({ error: 'No available exits from current location' });
    }

    const chosenDirection = freeDirections[Math.floor(Math.random() * freeDirections.length)];
    const oppositeDirection = {
      'north': 'south',
      'south': 'north',
      'east': 'west',
      'west': 'east'
    }[chosenDirection];

    // Calculate new coordinates
    let coordinates = {
      x: currentLocation.coordinates_x,
      y: currentLocation.coordinates_y,
      z: currentLocation.coordinates_z
    };

    switch (chosenDirection) {
      case 'north': coordinates.y += 1; break;
      case 'south': coordinates.y -= 1; break;
      case 'east': coordinates.x += 1; break;
      case 'west': coordinates.x -= 1; break;
    }

    // Insert new location
    const insertResult = await db.query(
      `INSERT INTO locations (name, description, type, coordinates_x, coordinates_y, coordinates_z, connections, environment_data, generated_by_ai) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        location.name,
        location.description,
        location.type || 'room',
        coordinates.x,
        coordinates.y,
        coordinates.z,
        JSON.stringify({ [oppositeDirection]: currentLocationId }),
        JSON.stringify(location.environment || {}),
        true
      ]
    );

    const newLocationId = insertResult.rows[0].id;

    // Update current location to add connection to new location
    const updatedCurrentConnections = { ...currentConnections, [chosenDirection]: newLocationId };
    await db.query(
      'UPDATE locations SET connections = $1 WHERE id = $2',
      [JSON.stringify(updatedCurrentConnections), currentLocationId]
    );

    await db.query(
      'INSERT INTO ai_generations (content_type, content_id, prompt_used, tokens_used) VALUES ($1, $2, $3, $4)',
      ['location', newLocationId, 'Location generation', aiResult.tokens || 0]
    );

    res.json({
      success: true,
      location: insertResult.rows[0],
      direction: chosenDirection,
      message: `New area "${location.name}" created to the ${chosenDirection}!`
    });
  } catch (error) {
    console.error('Generate location error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/generate/npc', authenticateToken, async (req, res) => {
  try {
    const { locationId } = req.body;
    
    if (!locationId) {
      return res.status(400).json({ error: 'Location ID is required' });
    }

    const locationResult = await db.query(
      'SELECT name, description FROM locations WHERE id = $1',
      [locationId]
    );

    if (locationResult.rows.length === 0) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const location = locationResult.rows[0];
    const playerResult = await db.query(
      'SELECT level FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    const playerLevel = playerResult.rows[0]?.level || 1;

    const aiResult = await ollamaService.generateNPC(`${location.name}: ${location.description}`, playerLevel);
    
    if (!aiResult.success) {
      return res.status(500).json({ error: 'Failed to generate NPC', details: aiResult.error });
    }

    const npc = aiResult.npc;
    
    const insertResult = await db.query(
      `INSERT INTO npcs (name, description, location_id, personality, dialogue_state, stats, inventory, generated_by_ai) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        npc.name,
        npc.description,
        locationId,
        npc.personality || '',
        JSON.stringify(npc.dialogue || {}),
        JSON.stringify(npc.stats || { health: 50, level: 1 }),
        JSON.stringify(npc.inventory || []),
        true
      ]
    );

    await db.query(
      'INSERT INTO ai_generations (content_type, content_id, prompt_used, tokens_used) VALUES ($1, $2, $3, $4)',
      ['npc', insertResult.rows[0].id, 'NPC generation', aiResult.tokens || 0]
    );

    res.json({
      success: true,
      npc: insertResult.rows[0]
    });
  } catch (error) {
    console.error('Generate NPC error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/move', authenticateToken, async (req, res) => {
  try {
    const { direction } = req.body;
    
    const playerResult = await db.query(
      'SELECT current_location_id FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const currentLocationId = playerResult.rows[0].current_location_id;
    
    const locationResult = await db.query(
      'SELECT connections FROM locations WHERE id = $1',
      [currentLocationId]
    );

    const connections = locationResult.rows[0]?.connections || {};
    const targetLocationId = connections[direction];

    if (!targetLocationId) {
      return res.status(400).json({ error: 'Cannot move in that direction' });
    }

    // Check if this is a new location for the player
    const visitedResult = await db.query(
      `SELECT COUNT(*) as visit_count FROM game_events 
       WHERE player_id = (SELECT id FROM players WHERE user_id = $1) 
       AND event_type = 'move' 
       AND event_data->>'to' = $2`,
      [req.user.userId, targetLocationId.toString()]
    );

    const isNewLocation = visitedResult.rows[0].visit_count == 0;

    await db.query(
      'UPDATE players SET current_location_id = $1 WHERE user_id = $2',
      [targetLocationId, req.user.userId]
    );

    await db.query(
      'INSERT INTO game_events (player_id, event_type, event_data, location_id) VALUES ((SELECT id FROM players WHERE user_id = $1), $2, $3, $4)',
      [req.user.userId, 'move', JSON.stringify({ from: currentLocationId, to: targetLocationId, direction }), targetLocationId]
    );

    // Award experience for discovering a new location
    let expResult = null;
    if (isNewLocation) {
      const playerId = (await db.query('SELECT id FROM players WHERE user_id = $1', [req.user.userId])).rows[0].id;
      expResult = await experienceService.awardExperience(
        playerId, 
        experienceService.getExperienceValues().exploration.discover_location,
        'location_discovery'
      );
    }

    res.json({ 
      success: true, 
      newLocationId: targetLocationId,
      newLocation: isNewLocation,
      expGained: expResult?.expGained || 0,
      leveledUp: expResult?.leveledUp || false,
      newLevel: expResult?.newLevel
    });
  } catch (error) {
    console.error('Move error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/npc/talk', authenticateToken, async (req, res) => {
  try {
    const { npcId, message } = req.body;
    
    const npcResult = await db.query(
      'SELECT * FROM npcs WHERE id = $1',
      [npcId]
    );

    if (npcResult.rows.length === 0) {
      return res.status(404).json({ error: 'NPC not found' });
    }

    const npc = npcResult.rows[0];
    const context = {
      location: npc.location_id,
      npcStats: npc.stats,
      previousDialogue: npc.dialogue_state
    };

    const aiResult = await ollamaService.generateDialogue(
      npc.name,
      npc.personality,
      message,
      context
    );

    if (!aiResult.success) {
      return res.status(500).json({ error: 'Failed to generate dialogue', details: aiResult.error });
    }

    await db.query(
      'INSERT INTO game_events (player_id, event_type, event_data, location_id) VALUES ((SELECT id FROM players WHERE user_id = $1), $2, $3, $4)',
      [req.user.userId, 'dialogue', JSON.stringify({ npcId, playerMessage: message, npcResponse: aiResult.content }), npc.location_id]
    );

    res.json({
      success: true,
      npcResponse: aiResult.content
    });
  } catch (error) {
    console.error('NPC dialogue error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/action', authenticateToken, async (req, res) => {
  try {
    const { action } = req.body;
    
    const playerResult = await db.query(
      'SELECT p.current_location_id, l.name as location_name, l.description FROM players p JOIN locations l ON p.current_location_id = l.id WHERE p.user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const location = playerResult.rows[0];
    let response = '';

    switch (action.toLowerCase()) {
      case 'look':
        response = `You are in ${location.location_name}. ${location.description}`;
        
        // Add NPCs and objects info
        const npcsResult = await db.query('SELECT name FROM npcs WHERE location_id = $1', [location.current_location_id]);
        const objectsResult = await db.query('SELECT name FROM game_objects WHERE location_id = $1', [location.current_location_id]);
        
        if (npcsResult.rows.length > 0) {
          response += ` You see ${npcsResult.rows.map(npc => npc.name).join(', ')} here.`;
        }
        
        if (objectsResult.rows.length > 0) {
          response += ` There are some items here: ${objectsResult.rows.map(obj => obj.name).join(', ')}.`;
        }
        break;

      case 'rest':
        await db.query(
          'UPDATE players SET health = LEAST(health + 10, max_health) WHERE user_id = $1',
          [req.user.userId]
        );
        response = 'You take a moment to rest and recover some health (+10 HP).';
        break;

      case 'search':
        // Search mechanic - chance to find items
        const searchChance = Math.random();
        if (searchChance > 0.6) {
          response = 'You search carefully but find nothing of interest.';
        } else if (searchChance > 0.3) {
          response = 'You discover some interesting details about this place, but nothing valuable.';
        } else {
          // Generate a random item and add to inventory
          try {
            const locationDescription = `${location.location_name}: ${location.description}`;
            const playerResult = await db.query('SELECT level FROM players WHERE user_id = $1', [req.user.userId]);
            const playerLevel = playerResult.rows[0]?.level || 1;
            
            const itemTypes = ['material', 'consumable', 'tool'];
            const randomType = itemTypes[Math.floor(Math.random() * itemTypes.length)];
            
            const aiResult = await ollamaService.generateItem(locationDescription, playerLevel, randomType);
            
            if (aiResult.success) {
              // Insert the item template
              const insertResult = await db.query(`
                INSERT INTO items (name, description, type, category, rarity, properties, stackable, max_stack, weight, value, requirements, effects, generated_by_ai) 
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *
              `, [
                aiResult.item.name,
                aiResult.item.description,
                aiResult.item.type,
                aiResult.item.category || aiResult.item.type,
                aiResult.item.rarity || 'common',
                JSON.stringify(aiResult.item.properties || {}),
                aiResult.item.stackable || false,
                aiResult.item.max_stack || 1,
                aiResult.item.weight || 1,
                aiResult.item.value || 1,
                JSON.stringify(aiResult.item.requirements || {}),
                JSON.stringify(aiResult.item.effects || []),
                true
              ]);
              
              const newItem = insertResult.rows[0];
              
              // Create item instance in the current location
              await db.query(`
                INSERT INTO item_instances (item_id, quantity, location_id, condition_durability)
                VALUES ($1, $2, $3, $4)
              `, [
                newItem.id,
                1,
                location.current_location_id,
                newItem.properties?.max_durability || null
              ]);
              
              // Log the generation
              await db.query(
                'INSERT INTO ai_generations (content_type, content_id, prompt_used, tokens_used) VALUES ($1, $2, $3, $4)',
                ['item', newItem.id, 'Search found item', aiResult.tokens || 0]
              );
              
              response = `You found something while searching: ${newItem.name}! It appears on the ground here.`;
            } else {
              response = 'You found something interesting, but it crumbles to dust as you touch it.';
            }
          } catch (error) {
            console.error('Search item generation error:', error);
            response = 'You found something, but it slips away before you can grab it.';
          }
        }
        break;

      default:
        // Use AI to process unknown actions
        try {
          const locationDescription = `${location.location_name}: ${location.description}`;
          
          // Get NPCs and objects in location for context
          const npcsResult = await db.query('SELECT name, description FROM npcs WHERE location_id = $1', [location.current_location_id]);
          const objectsResult = await db.query('SELECT name, description FROM game_objects WHERE location_id = $1', [location.current_location_id]);
          const itemsResult = await db.query(`
            SELECT i.name, i.description FROM item_instances ii 
            JOIN items i ON ii.item_id = i.id 
            WHERE ii.location_id = $1
          `, [location.current_location_id]);
          
          let contextInfo = `Location: ${locationDescription}`;
          if (npcsResult.rows.length > 0) {
            contextInfo += `\nNPCs present: ${npcsResult.rows.map(npc => `${npc.name} - ${npc.description}`).join(', ')}`;
          }
          if (objectsResult.rows.length > 0) {
            contextInfo += `\nObjects present: ${objectsResult.rows.map(obj => `${obj.name} - ${obj.description}`).join(', ')}`;
          }
          if (itemsResult.rows.length > 0) {
            contextInfo += `\nItems present: ${itemsResult.rows.map(item => `${item.name} - ${item.description}`).join(', ')}`;
          }
          
          const aiPrompt = `You are a dungeon master for a fantasy adventure game. A player has entered the command: "${action}"
          
Current game context:
${contextInfo}

Please respond as if you are describing what happens when the player attempts this action. Be creative, descriptive, and engaging. Consider:
- If the action is impossible or doesn't make sense, explain why in a helpful way
- If the action is examining something, describe it in detail
- If the action involves interacting with NPCs or objects, describe the interaction
- Keep responses to 2-3 sentences maximum
- Write in second person ("You...")
- Stay in character as a dungeon master

Response:`;

          const aiResult = await ollamaService.generateContent(aiPrompt, 'action_response');
          
          if (aiResult.success && aiResult.content) {
            response = aiResult.content.trim();
            // Remove quotes if the AI wrapped the response in them
            if (response.startsWith('"') && response.endsWith('"')) {
              response = response.slice(1, -1);
            }
          } else {
            response = "You attempt the action, but nothing significant happens.";
          }
        } catch (error) {
          console.error('AI action processing error:', error);
          response = "You try to do something, but the world seems unresponsive right now.";
        }
    }

    // Log the action
    await db.query(
      'INSERT INTO game_events (player_id, event_type, event_data, location_id) VALUES ((SELECT id FROM players WHERE user_id = $1), $2, $3, $4)',
      [req.user.userId, 'action', JSON.stringify({ action, response }), location.current_location_id]
    );

    res.json({ success: true, message: response });
  } catch (error) {
    console.error('Action error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/inventory', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        ii.id as instance_id,
        ii.quantity, 
        ii.equipped, 
        ii.equipment_slot,
        ii.condition_durability,
        ii.custom_properties,
        i.*
      FROM item_instances ii
      JOIN items i ON ii.item_id = i.id
      WHERE ii.owner_player_id = (SELECT id FROM players WHERE user_id = $1)
      ORDER BY i.type, i.name
    `, [req.user.userId]);

    // Format for frontend compatibility
    const inventory = result.rows.map(row => ({
      id: row.id, // item template ID
      instance_id: row.instance_id, // unique instance ID
      name: row.name,
      description: row.description,
      type: row.type,
      category: row.category,
      rarity: row.rarity,
      properties: row.properties,
      stackable: row.stackable,
      max_stack: row.max_stack,
      weight: row.weight,
      value: row.value,
      requirements: row.requirements,
      effects: row.effects,
      generated_by_ai: row.generated_by_ai,
      quantity: row.quantity,
      equipped: row.equipped || false,
      slot: row.equipment_slot,
      condition_durability: row.condition_durability,
      custom_properties: row.custom_properties || {}
    }));

    res.json({ inventory });
  } catch (error) {
    console.error('Get inventory error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/generate/item', authenticateToken, async (req, res) => {
  try {
    const { itemType = 'random', addToInventory = false } = req.body;
    
    // Get player's current location and level for context
    const playerResult = await db.query(`
      SELECT p.id as player_id, p.level, p.current_location_id, l.name as location_name, l.description
      FROM players p 
      JOIN locations l ON p.current_location_id = l.id 
      WHERE p.user_id = $1
    `, [req.user.userId]);

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const player = playerResult.rows[0];
    const locationDescription = `${player.location_name}: ${player.description}`;

    const aiResult = await ollamaService.generateItem(locationDescription, player.level, itemType);
    
    if (!aiResult.success) {
      return res.status(500).json({ error: 'Failed to generate item', details: aiResult.error });
    }

    const item = aiResult.item;
    
    // Insert the generated item template
    const insertResult = await db.query(`
      INSERT INTO items (name, description, type, category, rarity, properties, stackable, max_stack, weight, value, requirements, effects, generated_by_ai) 
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *
    `, [
      item.name,
      item.description,
      item.type,
      item.category || item.type,
      item.rarity || 'common',
      JSON.stringify(item.properties || {}),
      item.stackable || false,
      item.max_stack || 1,
      item.weight || 1,
      item.value || 1,
      JSON.stringify(item.requirements || {}),
      JSON.stringify(item.effects || []),
      true
    ]);

    const newItem = insertResult.rows[0];

    // If requested, add directly to player inventory (for testing)
    let itemInstance = null;
    if (addToInventory) {
      const instanceResult = await db.query(`
        INSERT INTO item_instances (item_id, quantity, owner_player_id, condition_durability)
        VALUES ($1, $2, $3, $4) RETURNING *
      `, [
        newItem.id,
        1,
        player.player_id,
        newItem.properties?.max_durability || 100
      ]);
      itemInstance = instanceResult.rows[0];
    }

    // Log the generation
    await db.query(
      'INSERT INTO ai_generations (content_type, content_id, prompt_used, tokens_used) VALUES ($1, $2, $3, $4)',
      ['item', newItem.id, 'Item generation', aiResult.tokens || 0]
    );

    res.json({
      success: true,
      item: newItem,
      instance: itemInstance,
      addedToInventory: addToInventory
    });
  } catch (error) {
    console.error('Generate item error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/item/pickup', authenticateToken, async (req, res) => {
  try {
    const { objectId } = req.body;
    
    if (!objectId) {
      return res.status(400).json({ error: 'Object ID is required' });
    }

    // Get player info and current location
    const playerResult = await db.query('SELECT id, current_location_id FROM players WHERE user_id = $1', [req.user.userId]);
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    const { id: playerId, current_location_id: playerLocationId } = playerResult.rows[0];

    // Get the item instance and verify it's in the same location as the player
    const instanceResult = await db.query(`
      SELECT ii.*, i.name, i.stackable, i.max_stack
      FROM item_instances ii
      JOIN items i ON ii.item_id = i.id
      WHERE ii.id = $1 AND ii.location_id = $2
    `, [objectId, playerLocationId]);

    if (instanceResult.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found in this location' });
    }

    const instance = instanceResult.rows[0];
    
    // Check if player already has this item type and can stack
    if (instance.stackable) {
      const existingResult = await db.query(
        'SELECT ii.* FROM item_instances ii WHERE ii.owner_player_id = $1 AND ii.item_id = $2 AND ii.quantity < $3',
        [playerId, instance.item_id, instance.max_stack]
      );

      if (existingResult.rows.length > 0) {
        const existing = existingResult.rows[0];
        const newQuantity = Math.min(existing.quantity + instance.quantity, instance.max_stack);
        const leftover = (existing.quantity + instance.quantity) - newQuantity;
        
        // Update existing stack
        await db.query(
          'UPDATE item_instances SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [newQuantity, existing.id]
        );
        
        if (leftover > 0) {
          // Update the ground item with remaining quantity
          await db.query(
            'UPDATE item_instances SET quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [leftover, objectId]
          );
          res.json({ success: true, message: `${instance.name} partially added to existing stack (${leftover} remaining on ground)` });
        } else {
          // Remove the ground item completely
          await db.query('DELETE FROM item_instances WHERE id = $1', [objectId]);
          res.json({ success: true, message: `${instance.name} added to existing stack` });
        }
        return;
      }
    }

    // Move the item instance to player inventory
    await db.query(
      'UPDATE item_instances SET location_id = NULL, owner_player_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [playerId, objectId]
    );
    
    res.json({ success: true, message: `${instance.name} added to inventory` });

  } catch (error) {
    console.error('Pickup item error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/item/equip', authenticateToken, async (req, res) => {
  try {
    const { itemId, slot } = req.body;
    
    const playerResult = await db.query('SELECT id FROM players WHERE user_id = $1', [req.user.userId]);
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    const playerId = playerResult.rows[0].id;

    // Check if the item belongs to the player
    const itemCheck = await db.query(
      'SELECT ii.id, i.name FROM item_instances ii JOIN items i ON ii.item_id = i.id WHERE ii.id = $1 AND ii.owner_player_id = $2',
      [itemId, playerId]
    );

    if (itemCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found in your inventory' });
    }

    const itemName = itemCheck.rows[0].name;

    // Unequip any item currently in this slot
    await db.query(
      'UPDATE item_instances SET equipped = FALSE, equipment_slot = NULL WHERE owner_player_id = $1 AND equipment_slot = $2',
      [playerId, slot]
    );

    // Equip the new item
    const isCurrentlyEquipped = await db.query(
      'SELECT equipped FROM item_instances WHERE id = $1',
      [itemId]
    );

    if (isCurrentlyEquipped.rows[0]?.equipped) {
      // Unequip the item
      await db.query(
        'UPDATE item_instances SET equipped = FALSE, equipment_slot = NULL WHERE id = $1',
        [itemId]
      );
      res.json({ success: true, message: `${itemName} unequipped` });
    } else {
      // Equip the item
      await db.query(
        'UPDATE item_instances SET equipped = TRUE, equipment_slot = $1 WHERE id = $2',
        [slot, itemId]
      );
      res.json({ success: true, message: `${itemName} equipped` });
    }

  } catch (error) {
    console.error('EQUIP ITEM ERROR:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

router.post('/item/use', authenticateToken, async (req, res) => {
  try {
    const { itemId } = req.body;
    
    const playerResult = await db.query('SELECT id FROM players WHERE user_id = $1', [req.user.userId]);
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    const playerId = playerResult.rows[0].id;

    // Get item details using item_instances
    const itemResult = await db.query(`
      SELECT i.*, ii.quantity, ii.id as instance_id, ii.condition_durability
      FROM items i 
      JOIN item_instances ii ON i.id = ii.item_id 
      WHERE ii.owner_player_id = $1 AND ii.id = $2
    `, [playerId, itemId]);

    if (itemResult.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found in inventory' });
    }

    const item = itemResult.rows[0];
    
    // Check durability for non-consumables
    if (item.type !== 'consumable' && item.condition_durability <= 10) {
      return res.status(400).json({ error: 'Item is too damaged to use' });
    }

    // Apply item effects (simplified)
    if (item.effects && item.effects.length > 0) {
      for (const effect of item.effects) {
        if (effect.type === 'heal') {
          await db.query(
            'UPDATE players SET health = LEAST(health + $2, max_health) WHERE id = $1',
            [playerId, effect.value]
          );
        }
      }
    }

    // Consume the item if it's consumable
    if (item.type === 'consumable') {
      if (item.quantity > 1) {
        await db.query(
          'UPDATE item_instances SET quantity = quantity - 1 WHERE id = $1',
          [item.instance_id]
        );
      } else {
        await db.query(
          'DELETE FROM item_instances WHERE id = $1',
          [item.instance_id]
        );
      }
    } else {
      // For non-consumables, damage the item slightly when used
      if (item.condition_durability > 0) {
        const newDurability = Math.max(0, item.condition_durability - 2);
        await db.query(
          'UPDATE item_instances SET condition_durability = $1 WHERE id = $2',
          [newDurability, item.instance_id]
        );
      }
    }

    res.json({ 
      success: true, 
      message: `Used ${item.name}`,
      effects: item.effects || []
    });
  } catch (error) {
    console.error('USE ITEM ERROR:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

router.get('/ollama/status', authenticateToken, async (req, res) => {
  try {
    const status = await ollamaService.checkConnection();
    res.json(status);
  } catch (error) {
    console.error('Ollama status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Container System Endpoints

// Move item between containers
router.post('/container/move-item', authenticateToken, async (req, res) => {
  try {
    const { itemInstanceId, containerType, containerId } = req.body;
    
    // Get player ID
    const playerResult = await db.query(
      'SELECT id FROM players WHERE user_id = $1',
      [req.user.userId]
    );
    
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    
    const playerId = playerResult.rows[0].id;
    
    const result = await containerManager.moveItem(
      itemInstanceId, 
      containerType, 
      containerId, 
      playerId
    );
    
    res.json(result);
  } catch (error) {
    console.error('Move item error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get contents of a container recursively
router.get('/container/:containerType/:containerId/contents', authenticateToken, async (req, res) => {
  try {
    const { containerType, containerId } = req.params;
    const maxDepth = parseInt(req.query.depth) || 10;
    
    // Get player ID for access checks
    const playerResult = await db.query(
      'SELECT id FROM players WHERE user_id = $1',
      [req.user.userId]
    );
    
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    
    const playerId = playerResult.rows[0].id;
    
    // Check if player can access this container
    const canAccess = await containerManager.playerCanAccessContainer(
      playerId, 
      containerType, 
      parseInt(containerId)
    );
    
    if (!canAccess) {
      return res.status(403).json({ error: 'Cannot access this container' });
    }
    
    const result = await containerManager.getContainerContents(
      containerType, 
      parseInt(containerId), 
      maxDepth
    );
    
    res.json(result);
  } catch (error) {
    console.error('Get container contents error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create a new container item (chest, bag, etc.)
router.post('/container/create', authenticateToken, async (req, res) => {
  try {
    const { name, description, containerType, capacity, weightLimit, category } = req.body;
    
    // Get player ID
    const playerResult = await db.query(
      'SELECT id FROM players WHERE user_id = $1',
      [req.user.userId]
    );
    
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    
    const playerId = playerResult.rows[0].id;
    
    const itemData = {
      name: name || 'Storage Container',
      description: description || 'A container for storing items.',
      type: 'container',
      category: category || 'storage',
      rarity: 'common',
      container_capacity: capacity || 10,
      container_weight_limit: weightLimit || 100,
      container_type: containerType || 'chest',
      weight: 5,
      value: 20,
      properties: {
        durability: 100,
        max_durability: 100
      }
    };
    
    const result = await containerManager.createContainerItem(itemData, playerId);
    
    res.json(result);
  } catch (error) {
    console.error('Create container error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Generate AI container with items
router.post('/container/generate', authenticateToken, async (req, res) => {
  try {
    const { containerType = 'chest', theme = 'dungeon' } = req.body;
    
    // Get player info
    const playerResult = await db.query(
      'SELECT id, level FROM players WHERE user_id = $1',
      [req.user.userId]
    );
    
    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }
    
    const { id: playerId, level: playerLevel } = playerResult.rows[0];
    
    // Generate container using AI
    const aiResult = await ollamaService.generateContainer(
      containerType,
      theme,
      playerLevel
    );
    
    if (!aiResult.success) {
      return res.status(500).json({ error: 'Failed to generate container' });
    }
    
    const containerData = aiResult.container;
    
    // Create the container
    const result = await containerManager.createContainerItem(containerData, playerId);
    
    if (!result.success) {
      return res.json(result);
    }
    
    // Generate some items to put in the container
    if (containerData.items && containerData.items.length > 0) {
      for (const itemData of containerData.items) {
        try {
          // Create the item
          const itemResult = await db.query(
            `INSERT INTO items (name, description, type, category, rarity, properties, weight, value)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [
              itemData.name,
              itemData.description,
              itemData.type,
              itemData.category,
              itemData.rarity || 'common',
              JSON.stringify(itemData.properties || {}),
              itemData.weight || 1,
              itemData.value || 1
            ]
          );
          
          // Create item instance inside the container
          await db.query(
            `INSERT INTO item_instances (item_id, quantity, container_item_id)
             VALUES ($1, $2, $3)`,
            [
              itemResult.rows[0].id,
              itemData.quantity || 1,
              result.instance.id
            ]
          );
        } catch (itemError) {
          console.error('Error adding item to container:', itemError);
        }
      }
    }
    
    res.json({ 
      success: true, 
      container: result,
      message: `Generated ${containerData.name} with ${containerData.items?.length || 0} items`
    });
  } catch (error) {
    console.error('Generate container error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Combat System Routes
const combatService = require('../services/combatService');

// Start combat with an NPC
router.post('/combat/start', authenticateToken, async (req, res) => {
  try {
    const { npcId } = req.body;
    
    if (!npcId) {
      return res.status(400).json({ error: 'NPC ID is required' });
    }
    
    // Check if player already has an active combat session
    const existingSession = await combatService.getActiveCombatSession(req.user.playerId);
    if (existingSession) {
      return res.status(400).json({ error: 'You are already in combat' });
    }
    
    const result = await combatService.startCombat(req.user.playerId, npcId);
    
    // Broadcast combat start to other players in the location
    req.app.get('io').to(`location_${req.player.current_location_id}`).emit('combatStarted', {
      playerId: req.user.playerId,
      playerName: req.player.name,
      npcId: npcId,
      npcName: result.npc.name
    });
    
    res.json(result);
  } catch (error) {
    console.error('Start combat error:', error);
    res.status(400).json({ error: error.message });
  }
});

// Execute a combat action
router.post('/combat/action', authenticateToken, async (req, res) => {
  try {
    const { combatSessionId, action } = req.body;
    
    if (!combatSessionId || !action) {
      return res.status(400).json({ error: 'Combat session ID and action are required' });
    }
    
    const result = await combatService.executeCombatAction(combatSessionId, req.user.playerId, action);
    
    // Broadcast combat action to other players in the location
    req.app.get('io').to(`location_${req.player.current_location_id}`).emit('combatAction', {
      playerId: req.user.playerId,
      playerName: req.player.name,
      combatLog: result.combatLog,
      combatEnded: result.combatEnded
    });
    
    res.json(result);
  } catch (error) {
    console.error('Combat action error:', error);
    res.status(400).json({ error: error.message });
  }
});

// Get current combat session
router.get('/combat/current', authenticateToken, async (req, res) => {
  try {
    const session = await combatService.getActiveCombatSession(req.user.playerId);
    res.json({ session });
  } catch (error) {
    console.error('Get combat session error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Flee from combat
router.post('/combat/flee', authenticateToken, async (req, res) => {
  try {
    const { combatSessionId } = req.body;
    
    if (!combatSessionId) {
      return res.status(400).json({ error: 'Combat session ID is required' });
    }
    
    // Update combat session status to 'fled'
    await db.query(
      'UPDATE combat_sessions SET status = $1, winner = $2 WHERE id = $3 AND player_id = $4',
      ['fled', 'npc', combatSessionId, req.user.playerId]
    );
    
    // Broadcast flee to other players
    req.app.get('io').to(`location_${req.player.current_location_id}`).emit('combatFled', {
      playerId: req.user.playerId,
      playerName: req.player.name
    });
    
    res.json({ 
      success: true, 
      message: 'You successfully fled from combat!' 
    });
  } catch (error) {
    console.error('Flee combat error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Character Class Endpoints

router.get('/classes', authenticateToken, async (req, res) => {
  try {
    const classes = characterClassService.getAllClasses();
    res.json(classes);
  } catch (error) {
    console.error('Get classes error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/classes/:className', authenticateToken, async (req, res) => {
  try {
    const { className } = req.params;
    const classInfo = characterClassService.getClassInfo(className);
    
    if (!classInfo) {
      return res.status(404).json({ error: 'Character class not found' });
    }

    res.json(classInfo);
  } catch (error) {
    console.error('Get class info error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/player/class', authenticateToken, async (req, res) => {
  try {
    const { className } = req.body;
    
    if (!className) {
      return res.status(400).json({ error: 'Character class is required' });
    }

    // Get player ID
    const playerResult = await db.query(
      'SELECT id, character_class FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const player = playerResult.rows[0];
    
    // Check if player already has a class (prevent class changes for now)
    if (player.character_class && player.character_class !== 'warrior') {
      return res.status(400).json({ error: 'Character class already set' });
    }

    const result = await characterClassService.setPlayerClass(player.id, className);
    
    res.json({
      success: true,
      message: `Character class set to ${result.classInfo.name}!`,
      classInfo: result.classInfo,
      newStats: result.newStats
    });
  } catch (error) {
    console.error('Set player class error:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

router.get('/player/abilities', authenticateToken, async (req, res) => {
  try {
    const playerResult = await db.query(
      'SELECT id FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const abilities = await characterClassService.getPlayerAbilities(playerResult.rows[0].id);
    res.json({ abilities });
  } catch (error) {
    console.error('Get player abilities error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Item Durability Endpoints

router.post('/item/repair', authenticateToken, async (req, res) => {
  try {
    const { itemInstanceId, repairAmount = 25 } = req.body;
    
    if (!itemInstanceId) {
      return res.status(400).json({ error: 'Item instance ID is required' });
    }

    // Verify the item belongs to the player
    const ownershipResult = await db.query(
      `SELECT ii.owner_player_id, p.user_id 
       FROM item_instances ii 
       JOIN players p ON ii.owner_player_id = p.id 
       WHERE ii.id = $1`,
      [itemInstanceId]
    );

    if (ownershipResult.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    if (ownershipResult.rows[0].user_id !== req.user.userId) {
      return res.status(403).json({ error: 'You do not own this item' });
    }

    // TODO: Add cost/material requirements for repair
    const repairCost = Math.ceil(repairAmount * 2); // 2 gold per durability point
    
    const result = await durabilityService.repairItem(itemInstanceId, repairAmount, repairCost);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json({
      success: true,
      message: result.message,
      itemName: result.itemName,
      repairAmount: result.repairAmount,
      newDurability: result.newDurability,
      conditionLabel: result.conditionLabel,
      cost: result.cost
    });
  } catch (error) {
    console.error('Repair item error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/player/damaged-items', authenticateToken, async (req, res) => {
  try {
    const playerResult = await db.query(
      'SELECT id FROM players WHERE user_id = $1',
      [req.user.userId]
    );

    if (playerResult.rows.length === 0) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const damagedItems = await durabilityService.getPlayerDamagedItems(playerResult.rows[0].id);
    res.json({ damagedItems });
  } catch (error) {
    console.error('Get damaged items error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/item/damage', authenticateToken, async (req, res) => {
  try {
    const { itemInstanceId, usageType, customLoss } = req.body;
    
    if (!itemInstanceId || !usageType) {
      return res.status(400).json({ error: 'Item instance ID and usage type are required' });
    }

    // Verify the item belongs to the player
    const ownershipResult = await db.query(
      `SELECT ii.owner_player_id, p.user_id 
       FROM item_instances ii 
       JOIN players p ON ii.owner_player_id = p.id 
       WHERE ii.id = $1`,
      [itemInstanceId]
    );

    if (ownershipResult.rows.length === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }

    if (ownershipResult.rows[0].user_id !== req.user.userId) {
      return res.status(403).json({ error: 'You do not own this item' });
    }

    const result = await durabilityService.damageItem(itemInstanceId, usageType, customLoss);
    
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json({
      success: true,
      message: result.message,
      itemName: result.itemName,
      durabilityLoss: result.durabilityLoss,
      newDurability: result.newDurability,
      conditionLabel: result.conditionLabel,
      isBroken: result.isBroken,
      isDestroyed: result.isDestroyed
    });
  } catch (error) {
    console.error('Damage item error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;