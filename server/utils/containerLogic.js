const db = require('../db/connection');

/**
 * Container hierarchy logic for the universal container system
 * Handles operations for rooms -> players/npcs/objects -> items -> nested items
 */

class ContainerManager {
  
  /**
   * Move an item instance to a new container
   * @param {number} itemInstanceId - The item instance to move
   * @param {string} containerType - 'location', 'player', 'npc', 'object', 'item'
   * @param {number} containerId - The ID of the destination container
   * @param {number} playerId - ID of player performing the action (for permissions)
   */
  async moveItem(itemInstanceId, containerType, containerId, playerId) {
    try {
      // Validate the move is allowed
      const canMove = await this.canMoveItem(itemInstanceId, containerType, containerId, playerId);
      if (!canMove.allowed) {
        return { success: false, error: canMove.reason };
      }

      // Get current item details
      const itemResult = await db.query(
        `SELECT ii.*, i.name, i.weight, i.is_container 
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.id = $1`,
        [itemInstanceId]
      );

      if (itemResult.rows.length === 0) {
        return { success: false, error: 'Item instance not found' };
      }

      const item = itemResult.rows[0];

      // Check container capacity and weight limits
      const capacityCheck = await this.checkContainerLimits(containerType, containerId, item.weight, 1);
      if (!capacityCheck.allowed) {
        return { success: false, error: capacityCheck.reason };
      }

      // Clear all container fields first
      await db.query(
        `UPDATE item_instances SET 
         location_id = NULL, 
         owner_player_id = NULL, 
         owner_npc_id = NULL,
         container_object_id = NULL,
         container_item_id = NULL,
         updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [itemInstanceId]
      );

      // Set the appropriate container field
      let updateQuery = 'UPDATE item_instances SET updated_at = CURRENT_TIMESTAMP';
      let params = [itemInstanceId];
      let paramIndex = 2;

      switch (containerType) {
        case 'location':
          updateQuery += ', location_id = $' + paramIndex;
          params.push(containerId);
          break;
        case 'player':
          updateQuery += ', owner_player_id = $' + paramIndex;
          params.push(containerId);
          break;
        case 'npc':
          updateQuery += ', owner_npc_id = $' + paramIndex;
          params.push(containerId);
          break;
        case 'object':
          updateQuery += ', container_object_id = $' + paramIndex;
          params.push(containerId);
          break;
        case 'item':
          updateQuery += ', container_item_id = $' + paramIndex;
          params.push(containerId);
          break;
        default:
          return { success: false, error: 'Invalid container type' };
      }

      updateQuery += ' WHERE id = $1';

      await db.query(updateQuery, params);

      return { success: true, message: `${item.name} moved to ${containerType}` };
    } catch (error) {
      console.error('Error moving item:', error);
      return { success: false, error: 'Failed to move item' };
    }
  }

  /**
   * Check if a player can move an item to a container
   */
  async canMoveItem(itemInstanceId, containerType, containerId, playerId) {
    try {
      // Get current item location and ownership
      const itemResult = await db.query(
        `SELECT ii.*, i.name
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.id = $1`,
        [itemInstanceId]
      );

      if (itemResult.rows.length === 0) {
        return { allowed: false, reason: 'Item not found' };
      }

      const item = itemResult.rows[0];

      // Check if player can access the current location of the item
      const hasAccess = await this.playerHasAccessToItem(playerId, item);
      if (!hasAccess) {
        return { allowed: false, reason: 'Cannot access this item' };
      }

      // Check if player can access the destination container
      const canAccess = await this.playerCanAccessContainer(playerId, containerType, containerId);
      if (!canAccess) {
        return { allowed: false, reason: 'Cannot access destination container' };
      }

      // Prevent circular containment (item cannot contain itself or its containers)
      if (containerType === 'item') {
        const isCircular = await this.wouldCreateCircularContainment(itemInstanceId, containerId);
        if (isCircular) {
          return { allowed: false, reason: 'Would create circular containment' };
        }
      }

      return { allowed: true };
    } catch (error) {
      console.error('Error checking move permission:', error);
      return { allowed: false, reason: 'Permission check failed' };
    }
  }

  /**
   * Check if a player has access to an item (can see/interact with it)
   */
  async playerHasAccessToItem(playerId, item) {
    try {
      // If item is in player's inventory, they have access
      if (item.owner_player_id === playerId) return true;

      // If item is in player's current location, they have access
      if (item.location_id) {
        const playerResult = await db.query(
          'SELECT current_location_id FROM players WHERE id = $1',
          [playerId]
        );
        
        if (playerResult.rows.length > 0) {
          return playerResult.rows[0].current_location_id === item.location_id;
        }
      }

      // If item is in a container the player can access, they have access
      if (item.container_item_id || item.container_object_id) {
        // For now, assume player can access containers in their location or inventory
        // This could be expanded for more complex access rules
        return true;
      }

      return false;
    } catch (error) {
      console.error('Error checking item access:', error);
      return false;
    }
  }

  /**
   * Check if a player can access a container
   */
  async playerCanAccessContainer(playerId, containerType, containerId) {
    try {
      switch (containerType) {
        case 'location':
          // Player can access their current location
          const playerResult = await db.query(
            'SELECT current_location_id FROM players WHERE id = $1',
            [playerId]
          );
          return playerResult.rows.length > 0 && 
                 playerResult.rows[0].current_location_id === containerId;

        case 'player':
          // Player can only access their own inventory
          return playerId === containerId;

        case 'npc':
          // For now, players cannot put items in NPC inventories
          // This could be expanded for trading systems
          return false;

        case 'object':
          // Player can access objects in their current location
          const objectResult = await db.query(
            `SELECT go.location_id, p.current_location_id
             FROM game_objects go, players p
             WHERE go.id = $1 AND p.id = $2`,
            [containerId, playerId]
          );
          return objectResult.rows.length > 0 && 
                 objectResult.rows[0].location_id === objectResult.rows[0].current_location_id;

        case 'item':
          // Player can access item containers in their inventory or current location
          const itemResult = await db.query(
            `SELECT ii.owner_player_id, ii.location_id, p.current_location_id
             FROM item_instances ii, players p
             WHERE ii.id = $1 AND p.id = $2`,
            [containerId, playerId]
          );
          
          if (itemResult.rows.length === 0) return false;
          
          const itemData = itemResult.rows[0];
          return itemData.owner_player_id === playerId || 
                 itemData.location_id === itemData.current_location_id;

        default:
          return false;
      }
    } catch (error) {
      console.error('Error checking container access:', error);
      return false;
    }
  }

  /**
   * Check container capacity and weight limits
   */
  async checkContainerLimits(containerType, containerId, itemWeight, itemCount) {
    try {
      // Get container limits based on type
      let capacity = null;
      let weightLimit = null;

      if (containerType === 'item') {
        const containerResult = await db.query(
          `SELECT i.container_capacity, i.container_weight_limit 
           FROM item_instances ii 
           JOIN items i ON ii.item_id = i.id 
           WHERE ii.id = $1 AND i.is_container = true`,
          [containerId]
        );

        if (containerResult.rows.length === 0) {
          return { allowed: false, reason: 'Container item not found or not a container' };
        }

        capacity = containerResult.rows[0].container_capacity;
        weightLimit = containerResult.rows[0].container_weight_limit;
      }

      // Check current contents
      const contentsResult = await db.query(
        `SELECT COUNT(*) as item_count, SUM(i.weight * ii.quantity) as total_weight
         FROM container_contents cc
         JOIN items i ON cc.item_name = i.name
         JOIN item_instances ii ON cc.item_instance_id = ii.id
         WHERE cc.container_type = $1 AND cc.container_id = $2`,
        [containerType, containerId]
      );

      const currentCount = parseInt(contentsResult.rows[0].item_count) || 0;
      const currentWeight = parseInt(contentsResult.rows[0].total_weight) || 0;

      // Check capacity limit
      if (capacity !== null && currentCount + itemCount > capacity) {
        return { allowed: false, reason: `Container is full (${currentCount}/${capacity} items)` };
      }

      // Check weight limit
      if (weightLimit !== null && currentWeight + itemWeight > weightLimit) {
        return { allowed: false, reason: `Container would be overloaded (${currentWeight + itemWeight}/${weightLimit} weight)` };
      }

      return { allowed: true };
    } catch (error) {
      console.error('Error checking container limits:', error);
      return { allowed: false, reason: 'Failed to check container limits' };
    }
  }

  /**
   * Check if moving an item would create circular containment
   */
  async wouldCreateCircularContainment(itemInstanceId, targetContainerItemId) {
    try {
      // Get all containers that contain the item (recursive)
      const result = await db.query(
        `WITH RECURSIVE container_chain AS (
          -- Start with the target container
          SELECT id, container_item_id, 0 as depth
          FROM item_instances 
          WHERE id = $1
          
          UNION ALL
          
          -- Follow the chain of containers
          SELECT ii.id, ii.container_item_id, cc.depth + 1
          FROM item_instances ii
          JOIN container_chain cc ON ii.id = cc.container_item_id
          WHERE cc.depth < 10
        )
        SELECT id FROM container_chain WHERE id = $2`,
        [targetContainerItemId, itemInstanceId]
      );

      return result.rows.length > 0;
    } catch (error) {
      console.error('Error checking circular containment:', error);
      return true; // Err on the side of caution
    }
  }

  /**
   * Get all contents of a container recursively
   */
  async getContainerContents(containerType, containerId, maxDepth = 10) {
    try {
      const result = await db.query(
        'SELECT * FROM get_container_contents_recursive($1, $2, $3)',
        [containerType, containerId, maxDepth]
      );

      return { success: true, contents: result.rows };
    } catch (error) {
      console.error('Error getting container contents:', error);
      return { success: false, error: 'Failed to get container contents' };
    }
  }

  /**
   * Create a new container item
   */
  async createContainerItem(itemData, playerId) {
    try {
      // Create the base item
      const itemResult = await db.query(
        `INSERT INTO items (name, description, type, category, rarity, properties, 
         is_container, container_capacity, container_weight_limit, container_type,
         weight, value)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          itemData.name,
          itemData.description,
          itemData.type || 'container',
          itemData.category || 'storage',
          itemData.rarity || 'common',
          JSON.stringify(itemData.properties || {}),
          true,
          itemData.container_capacity || 10,
          itemData.container_weight_limit || 100,
          itemData.container_type || 'chest',
          itemData.weight || 5,
          itemData.value || 10
        ]
      );

      // Create an instance of the container
      const playerResult = await db.query(
        'SELECT current_location_id FROM players WHERE id = $1',
        [playerId]
      );

      if (playerResult.rows.length === 0) {
        throw new Error('Player not found');
      }

      const instanceResult = await db.query(
        `INSERT INTO item_instances (item_id, quantity, location_id)
         VALUES ($1, 1, $2)
         RETURNING *`,
        [itemResult.rows[0].id, playerResult.rows[0].current_location_id]
      );

      return { 
        success: true, 
        item: itemResult.rows[0], 
        instance: instanceResult.rows[0] 
      };
    } catch (error) {
      console.error('Error creating container item:', error);
      return { success: false, error: 'Failed to create container item' };
    }
  }
}

module.exports = new ContainerManager();