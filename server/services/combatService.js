const db = require('../db/connection');
const experienceService = require('./experienceService');
const durabilityService = require('./durabilityService');

class CombatService {
  
  // Calculate base damage from player stats and equipped weapons
  calculatePlayerDamage(player) {
    let baseDamage = Math.floor(player.stats.strength / 2) + Math.floor(player.stats.dexterity / 4);
    let weaponDamage = 0;
    
    // Add weapon damage from equipped items
    if (player.inventory && Array.isArray(player.inventory)) {
      const equippedWeapon = player.inventory.find(item => 
        item.equipped && (item.type === 'weapon' || item.category === 'sword' || item.category === 'axe')
      );
      
      if (equippedWeapon && equippedWeapon.properties && equippedWeapon.properties.damage) {
        weaponDamage = equippedWeapon.properties.damage;
      }
    }
    
    // Add some randomness (80-120% of base damage)
    const totalBaseDamage = baseDamage + weaponDamage;
    const randomMultiplier = 0.8 + (Math.random() * 0.4);
    
    return Math.max(1, Math.floor(totalBaseDamage * randomMultiplier));
  }
  
  // Calculate base damage from NPC stats
  calculateNPCDamage(npc) {
    const level = npc.stats.level || 1;
    const baseDamage = Math.floor(level * 2.5) + Math.floor(Math.random() * level);
    
    // Add some randomness (70-130% of base damage)
    const randomMultiplier = 0.7 + (Math.random() * 0.6);
    
    return Math.max(1, Math.floor(baseDamage * randomMultiplier));
  }
  
  // Calculate defense reduction from equipped armor
  calculatePlayerDefense(player) {
    let defense = Math.floor(player.stats.constitution / 4);
    
    // Add armor defense from equipped items
    if (player.inventory && Array.isArray(player.inventory)) {
      const equippedArmor = player.inventory.filter(item => 
        item.equipped && item.type === 'armor' && item.properties && item.properties.defense
      );
      
      const armorDefense = equippedArmor.reduce((total, armor) => {
        return total + (armor.properties.defense || 0);
      }, 0);
      
      defense += armorDefense;
    }
    
    return defense;
  }
  
  // Calculate defense for NPCs
  calculateNPCDefense(npc) {
    const level = npc.stats.level || 1;
    return Math.floor(level * 1.5);
  }
  
  // Process an attack between attacker and defender
  processAttack(attacker, defender, attackerType, defenderType) {
    let damage, defense;
    
    // Calculate damage based on attacker type
    if (attackerType === 'player') {
      damage = this.calculatePlayerDamage(attacker);
    } else {
      damage = this.calculateNPCDamage(attacker);
    }
    
    // Calculate defense based on defender type
    if (defenderType === 'player') {
      defense = this.calculatePlayerDefense(defender);
    } else {
      defense = this.calculateNPCDefense(defender);
    }
    
    // Calculate final damage (minimum 1)
    const finalDamage = Math.max(1, damage - defense);
    
    // Apply damage
    const newHealth = Math.max(0, defender.health - finalDamage);
    
    return {
      damage: finalDamage,
      newHealth: newHealth,
      isDead: newHealth === 0,
      originalDamage: damage,
      defenseBlocked: damage - finalDamage
    };
  }
  
  // Start combat between player and NPC
  async startCombat(playerId, npcId) {
    try {
      // Get player data
      const playerResult = await db.query(
        'SELECT * FROM players WHERE id = $1',
        [playerId]
      );
      
      if (playerResult.rows.length === 0) {
        throw new Error('Player not found');
      }
      
      const player = playerResult.rows[0];
      
      // Get NPC data
      const npcResult = await db.query(
        'SELECT * FROM npcs WHERE id = $1',
        [npcId]
      );
      
      if (npcResult.rows.length === 0) {
        throw new Error('NPC not found');
      }
      
      const npc = npcResult.rows[0];
      
      // Check if NPC is hostile or can be attacked
      if (!npc.stats.hostile) {
        throw new Error('This NPC is not hostile and cannot be attacked');
      }
      
      // Check if they're in the same location
      if (player.current_location_id !== npc.location_id) {
        throw new Error('Player and NPC are not in the same location');
      }
      
      // Create combat session
      const combatResult = await db.query(`
        INSERT INTO combat_sessions (
          player_id, 
          npc_id, 
          player_health, 
          npc_health, 
          turn_order, 
          current_turn,
          status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `, [
        playerId,
        npcId,
        player.health,
        npc.stats.health,
        JSON.stringify(['player', 'npc']), // Simple turn order for now
        'player', // Player goes first
        'active'
      ]);
      
      return {
        success: true,
        combatSession: combatResult.rows[0],
        player: {
          id: player.id,
          name: player.name,
          health: player.health,
          max_health: player.max_health,
          stats: player.stats
        },
        npc: {
          id: npc.id,
          name: npc.name,
          health: npc.stats.health,
          level: npc.stats.level
        }
      };
      
    } catch (error) {
      console.error('Error starting combat:', error);
      throw error;
    }
  }
  
  // Execute a combat action (attack, defend, use item, etc.)
  async executeCombatAction(combatSessionId, playerId, action) {
    try {
      // Get combat session
      const sessionResult = await db.query(
        'SELECT * FROM combat_sessions WHERE id = $1 AND status = $2',
        [combatSessionId, 'active']
      );
      
      if (sessionResult.rows.length === 0) {
        throw new Error('Combat session not found or not active');
      }
      
      const session = sessionResult.rows[0];
      
      // Check if it's the player's turn
      if (session.current_turn !== 'player') {
        throw new Error('It is not your turn');
      }
      
      // Get current player and NPC data
      const [playerResult, npcResult] = await Promise.all([
        db.query('SELECT * FROM players WHERE id = $1', [session.player_id]),
        db.query('SELECT * FROM npcs WHERE id = $1', [session.npc_id])
      ]);
      
      const player = playerResult.rows[0];
      const npc = npcResult.rows[0];
      
      let combatLog = [];
      let playerNewHealth = session.player_health;
      let npcNewHealth = session.npc_health;
      let combatEnded = false;
      let winner = null;
      
      // Execute player action
      if (action.type === 'attack') {
        // Player attacks NPC
        const attackResult = this.processAttack(
          { ...player, health: playerNewHealth },
          { ...npc, health: npcNewHealth },
          'player',
          'npc'
        );
        
        npcNewHealth = attackResult.newHealth;
        
        combatLog.push({
          actor: player.name,
          action: 'attack',
          target: npc.name,
          damage: attackResult.damage,
          defenseBlocked: attackResult.defenseBlocked,
          result: attackResult.isDead ? 'killed' : 'damaged'
        });
        
        // Check if NPC is dead
        if (attackResult.isDead) {
          combatEnded = true;
          winner = 'player';
        }
      }
      
      // NPC's turn (if still alive)
      if (!combatEnded) {
        // Simple AI: NPC always attacks
        const npcAttackResult = this.processAttack(
          { ...npc, health: npcNewHealth },
          { ...player, health: playerNewHealth },
          'npc',
          'player'
        );
        
        playerNewHealth = npcAttackResult.newHealth;
        
        combatLog.push({
          actor: npc.name,
          action: 'attack',
          target: player.name,
          damage: npcAttackResult.damage,
          defenseBlocked: npcAttackResult.defenseBlocked,
          result: npcAttackResult.isDead ? 'killed' : 'damaged'
        });
        
        // Check if player is dead
        if (npcAttackResult.isDead) {
          combatEnded = true;
          winner = 'npc';
        }
      }
      
      // Update combat session
      const newStatus = combatEnded ? 'completed' : 'active';
      const nextTurn = combatEnded ? null : 'player'; // Player always goes first in next round
      
      await db.query(`
        UPDATE combat_sessions 
        SET player_health = $1, npc_health = $2, current_turn = $3, status = $4, winner = $5
        WHERE id = $6
      `, [playerNewHealth, npcNewHealth, nextTurn, newStatus, winner, combatSessionId]);
      
      // If combat ended, update player health in database and award experience
      if (combatEnded) {
        await db.query(
          'UPDATE players SET health = $1 WHERE id = $2',
          [playerNewHealth, session.player_id]
        );
        
        // Award experience if player won
        if (winner === 'player') {
          const expResult = await experienceService.awardExperience(
            session.player_id, 
            experienceService.getExperienceValues().combat.kill_npc(npc.stats.level),
            'combat_victory'
          );
          
          combatLog.push({
            actor: player.name,
            action: 'gained_experience',
            value: expResult.expGained
          });

          if (expResult.leveledUp) {
            combatLog.push({
              actor: player.name,
              action: 'leveled_up',
              value: expResult.newLevel,
              healthIncrease: expResult.healthIncrease
            });
          }
        }

        // Apply durability loss to equipment after combat
        const durabilityResults = await durabilityService.processCombatDurabilityLoss(
          session.player_id, 
          'combat_attack'
        );

        // Add durability messages to combat log
        durabilityResults.forEach(result => {
          if (result.isBroken || result.isDestroyed) {
            combatLog.push({
              actor: 'System',
              action: 'item_damaged',
              message: result.message
            });
          }
        });
      }
      
      return {
        success: true,
        combatSession: {
          id: combatSessionId,
          player_health: playerNewHealth,
          npc_health: npcNewHealth,
          current_turn: nextTurn,
          status: newStatus,
          winner: winner
        },
        combatLog: combatLog,
        combatEnded: combatEnded
      };
      
    } catch (error) {
      console.error('Error executing combat action:', error);
      throw error;
    }
  }
  
  // Get active combat session for a player
  async getActiveCombatSession(playerId) {
    try {
      const result = await db.query(
        'SELECT * FROM combat_sessions WHERE player_id = $1 AND status = $2',
        [playerId, 'active']
      );
      
      return result.rows[0] || null;
    } catch (error) {
      console.error('Error getting combat session:', error);
      return null;
    }
  }
}

module.exports = new CombatService();