const db = require('../db/connection');

class CharacterClassService {
  // Define character classes and their properties
  getClassDefinitions() {
    return {
      warrior: {
        name: 'Warrior',
        description: 'A mighty melee fighter with high strength and constitution. Excels at close combat and can withstand heavy damage.',
        baseStats: {
          strength: 16,
          dexterity: 12,
          intelligence: 8,
          constitution: 16
        },
        bonuses: {
          health: 10,
          meleeAttack: 2,
          defense: 2
        },
        abilities: ['heavy_armor_proficiency', 'rage'],
        preferredWeapons: ['sword', 'axe', 'shield'],
        icon: '⚔️'
      },
      mage: {
        name: 'Mage',
        description: 'A scholarly spellcaster who wields arcane magic. Powerful but fragile, relying on intelligence and magical abilities.',
        baseStats: {
          strength: 8,
          dexterity: 12,
          intelligence: 16,
          constitution: 10
        },
        bonuses: {
          mana: 15,
          magicAttack: 3,
          spellPower: 2
        },
        abilities: ['spellcasting', 'magical_identification', 'mana_regeneration'],
        preferredWeapons: ['staff', 'wand', 'orb'],
        icon: '🔮'
      },
      rogue: {
        name: 'Rogue',
        description: 'A nimble and cunning combatant who strikes from the shadows. High dexterity allows for critical hits and stealth.',
        baseStats: {
          strength: 12,
          dexterity: 16,
          intelligence: 12,
          constitution: 12
        },
        bonuses: {
          criticalChance: 10,
          sneakAttack: 2,
          dodgeChance: 5
        },
        abilities: ['stealth', 'lockpicking', 'trap_detection', 'backstab'],
        preferredWeapons: ['dagger', 'bow', 'throwing_knife'],
        icon: '🗡️'
      }
    };
  }

  // Get class information
  getClassInfo(className) {
    const classes = this.getClassDefinitions();
    return classes[className] || null;
  }

  // Get all available classes
  getAllClasses() {
    return Object.keys(this.getClassDefinitions()).map(key => ({
      id: key,
      ...this.getClassDefinitions()[key]
    }));
  }

  // Calculate starting stats for a class
  calculateStartingStats(className) {
    const classInfo = this.getClassInfo(className);
    if (!classInfo) {
      throw new Error(`Unknown character class: ${className}`);
    }

    const baseHealth = 100;
    const baseMana = 50;
    
    // Calculate health based on constitution
    const healthBonus = (classInfo.baseStats.constitution - 10) * 5;
    const totalHealth = baseHealth + healthBonus + (classInfo.bonuses.health || 0);

    // Calculate mana based on intelligence  
    const manaBonus = (classInfo.baseStats.intelligence - 10) * 3;
    const totalMana = baseMana + manaBonus + (classInfo.bonuses.mana || 0);

    return {
      health: totalHealth,
      maxHealth: totalHealth,
      mana: totalMana,
      maxMana: totalMana,
      stats: classInfo.baseStats,
      classAbilities: classInfo.abilities,
      classBonuses: classInfo.bonuses
    };
  }

  // Apply class bonuses to damage calculation
  applyClassBonuses(playerId, className, damage, damageType = 'physical', context = {}) {
    const classInfo = this.getClassInfo(className);
    if (!classInfo) return damage;

    let modifiedDamage = damage;

    switch (className) {
      case 'warrior':
        if (damageType === 'physical' || damageType === 'melee') {
          modifiedDamage += classInfo.bonuses.meleeAttack || 0;
        }
        break;

      case 'mage':
        if (damageType === 'magic' || damageType === 'spell') {
          modifiedDamage += classInfo.bonuses.magicAttack || 0;
        }
        break;

      case 'rogue':
        // Apply sneak attack bonus if attacking from behind or while stealthed
        if (context.fromBehind || context.stealthed) {
          modifiedDamage += classInfo.bonuses.sneakAttack || 0;
        }
        // Check for critical hit
        if (context.rollForCritical) {
          const critChance = classInfo.bonuses.criticalChance || 0;
          if (Math.random() * 100 < critChance) {
            modifiedDamage *= 1.5; // 50% bonus damage for crit
            context.wasCritical = true;
          }
        }
        break;
    }

    return Math.floor(modifiedDamage);
  }

  // Update player's class
  async setPlayerClass(playerId, className) {
    try {
      const classInfo = this.getClassInfo(className);
      if (!classInfo) {
        throw new Error(`Invalid character class: ${className}`);
      }

      const startingStats = this.calculateStartingStats(className);

      // Update player with new class and stats
      await db.query(
        `UPDATE players 
         SET character_class = $1, 
             stats = $2, 
             health = $3, 
             max_health = $4
         WHERE id = $5`,
        [
          className,
          JSON.stringify(startingStats.stats),
          startingStats.health,
          startingStats.maxHealth,
          playerId
        ]
      );

      // Log the class selection
      await db.query(
        `INSERT INTO game_events (player_id, event_type, event_data, location_id) 
         VALUES ($1, $2, $3, (SELECT current_location_id FROM players WHERE id = $1))`,
        [playerId, 'class_selection', JSON.stringify({
          className: className,
          classDisplayName: classInfo.name,
          newStats: startingStats.stats,
          newHealth: startingStats.health
        })]
      );

      return {
        success: true,
        className: className,
        classInfo: classInfo,
        newStats: startingStats
      };
    } catch (error) {
      console.error('Set player class error:', error);
      throw error;
    }
  }

  // Get player's class abilities
  async getPlayerAbilities(playerId) {
    try {
      const result = await db.query(
        'SELECT character_class FROM players WHERE id = $1',
        [playerId]
      );

      if (result.rows.length === 0) {
        return [];
      }

      const className = result.rows[0].character_class;
      const classInfo = this.getClassInfo(className);
      
      return classInfo ? classInfo.abilities : [];
    } catch (error) {
      console.error('Get player abilities error:', error);
      return [];
    }
  }

  // Check if player can use a specific ability
  async canPlayerUseAbility(playerId, abilityName) {
    const abilities = await this.getPlayerAbilities(playerId);
    return abilities.includes(abilityName);
  }
}

module.exports = new CharacterClassService();