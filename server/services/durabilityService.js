const db = require('../db/connection');

class DurabilityService {
  // Durability condition thresholds
  getConditionLabel(durability) {
    if (durability >= 90) return 'Excellent';
    if (durability >= 75) return 'Good';
    if (durability >= 50) return 'Fair';
    if (durability >= 25) return 'Poor';
    if (durability >= 10) return 'Very Poor';
    if (durability > 0) return 'Broken';
    return 'Destroyed';
  }

  getConditionColor(durability) {
    if (durability >= 75) return '#4caf50'; // Green
    if (durability >= 50) return '#ff9800'; // Orange
    if (durability >= 25) return '#f44336'; // Red
    return '#9e9e9e'; // Grey
  }

  // Calculate durability loss based on usage type
  calculateDurabilityLoss(itemType, itemCategory, usageType) {
    let baseLoss = 1;

    // Different usage types cause different wear
    switch (usageType) {
      case 'combat_attack':
        baseLoss = itemType === 'weapon' ? 2 : 1;
        break;
      case 'combat_defend':
        baseLoss = itemCategory === 'shield' || itemType === 'armor' ? 2 : 1;
        break;
      case 'craft':
        baseLoss = itemType === 'tool' ? 3 : 1;
        break;
      case 'use_consumable':
        baseLoss = 100; // Consumables are destroyed on use
        break;
      case 'heavy_use':
        baseLoss = 5;
        break;
      default:
        baseLoss = 1;
    }

    // Add some randomization (±1)
    const randomFactor = Math.random() * 2 - 1;
    return Math.max(1, Math.round(baseLoss + randomFactor));
  }

  // Apply durability loss to an item instance
  async damageItem(itemInstanceId, usageType, customLoss = null) {
    try {
      // Get current item info
      const result = await db.query(
        `SELECT ii.*, i.type, i.category, i.name 
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.id = $1`,
        [itemInstanceId]
      );

      if (result.rows.length === 0) {
        return { success: false, error: 'Item instance not found' };
      }

      const itemInstance = result.rows[0];
      const currentDurability = itemInstance.condition_durability || 100;

      // Calculate durability loss
      const durabilityLoss = customLoss || this.calculateDurabilityLoss(
        itemInstance.type, 
        itemInstance.category, 
        usageType
      );

      const newDurability = Math.max(0, currentDurability - durabilityLoss);

      // Update item durability
      await db.query(
        'UPDATE item_instances SET condition_durability = $1 WHERE id = $2',
        [newDurability, itemInstanceId]
      );

      // Log durability change
      await db.query(
        `INSERT INTO game_events (player_id, event_type, event_data, location_id) 
         VALUES ($1, $2, $3, $4)`,
        [
          itemInstance.owner_player_id,
          'item_durability_loss',
          JSON.stringify({
            itemName: itemInstance.name,
            durabilityLoss: durabilityLoss,
            previousDurability: currentDurability,
            newDurability: newDurability,
            usageType: usageType
          }),
          (await db.query('SELECT current_location_id FROM players WHERE id = $1', [itemInstance.owner_player_id])).rows[0]?.current_location_id || null
        ]
      );

      const conditionLabel = this.getConditionLabel(newDurability);
      const isBroken = newDurability <= 10;
      const isDestroyed = newDurability === 0;

      return {
        success: true,
        itemName: itemInstance.name,
        durabilityLoss: durabilityLoss,
        newDurability: newDurability,
        conditionLabel: conditionLabel,
        conditionColor: this.getConditionColor(newDurability),
        isBroken: isBroken,
        isDestroyed: isDestroyed,
        message: isDestroyed 
          ? `${itemInstance.name} has been destroyed!`
          : isBroken 
            ? `${itemInstance.name} is now broken and unusable!`
            : `${itemInstance.name} durability: ${newDurability}% (${conditionLabel})`
      };
    } catch (error) {
      console.error('Damage item error:', error);
      return { success: false, error: 'Failed to damage item' };
    }
  }

  // Repair an item
  async repairItem(itemInstanceId, repairAmount = 25, cost = 0) {
    try {
      const result = await db.query(
        `SELECT ii.*, i.name, i.max_durability 
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.id = $1`,
        [itemInstanceId]
      );

      if (result.rows.length === 0) {
        return { success: false, error: 'Item instance not found' };
      }

      const itemInstance = result.rows[0];
      const currentDurability = itemInstance.condition_durability || 0;
      const maxDurability = itemInstance.max_durability || 100;

      if (currentDurability >= maxDurability) {
        return { success: false, error: 'Item is already at full durability' };
      }

      const newDurability = Math.min(maxDurability, currentDurability + repairAmount);
      const actualRepair = newDurability - currentDurability;

      await db.query(
        'UPDATE item_instances SET condition_durability = $1 WHERE id = $2',
        [newDurability, itemInstanceId]
      );

      return {
        success: true,
        itemName: itemInstance.name,
        repairAmount: actualRepair,
        newDurability: newDurability,
        conditionLabel: this.getConditionLabel(newDurability),
        conditionColor: this.getConditionColor(newDurability),
        cost: cost,
        message: `${itemInstance.name} repaired by ${actualRepair}% (${this.getConditionLabel(newDurability)})`
      };
    } catch (error) {
      console.error('Repair item error:', error);
      return { success: false, error: 'Failed to repair item' };
    }
  }

  // Check if an item is usable based on durability
  isItemUsable(durability) {
    return durability > 10; // Items with 10% or less durability are unusable
  }

  // Get all damaged items for a player
  async getPlayerDamagedItems(playerId) {
    try {
      const result = await db.query(
        `SELECT ii.*, i.name, i.type, i.category 
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.owner_player_id = $1 AND ii.condition_durability < 100
         ORDER BY ii.condition_durability ASC`,
        [playerId]
      );

      return result.rows.map(item => ({
        ...item,
        conditionLabel: this.getConditionLabel(item.condition_durability),
        conditionColor: this.getConditionColor(item.condition_durability),
        isUsable: this.isItemUsable(item.condition_durability)
      }));
    } catch (error) {
      console.error('Get damaged items error:', error);
      return [];
    }
  }

  // Apply durability loss to equipped items during combat
  async processCombatDurabilityLoss(playerId, actionType = 'combat_attack') {
    try {
      const equippedItems = await db.query(
        `SELECT ii.*, i.name 
         FROM item_instances ii 
         JOIN items i ON ii.item_id = i.id 
         WHERE ii.owner_player_id = $1 AND ii.equipped = true`,
        [playerId]
      );

      const results = [];
      
      for (const item of equippedItems.rows) {
        // Random chance for durability loss (70% chance)
        if (Math.random() < 0.7) {
          const damageResult = await this.damageItem(item.id, actionType);
          if (damageResult.success) {
            results.push(damageResult);
          }
        }
      }

      return results;
    } catch (error) {
      console.error('Process combat durability loss error:', error);
      return [];
    }
  }
}

module.exports = new DurabilityService();