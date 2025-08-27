const db = require('../db/connection');

class ExperienceService {
  // Calculate experience required for a given level
  getExperienceRequired(level) {
    // Exponential growth: level^2 * 100 + level * 50
    return Math.floor(level * level * 100 + level * 50);
  }

  // Calculate total experience required to reach a level
  getTotalExperienceForLevel(level) {
    if (level <= 1) return 0;
    
    let total = 0;
    for (let i = 1; i < level; i++) {
      total += this.getExperienceRequired(i);
    }
    return total;
  }

  // Calculate what level a player should be based on total experience
  calculateLevelFromExperience(totalExp) {
    let level = 1;
    let expNeeded = 0;
    
    while (expNeeded <= totalExp) {
      level++;
      expNeeded += this.getExperienceRequired(level - 1);
    }
    
    return level - 1;
  }

  // Calculate experience to next level
  getExperienceToNextLevel(currentExp, currentLevel) {
    const totalExpForCurrentLevel = this.getTotalExperienceForLevel(currentLevel);
    const totalExpForNextLevel = this.getTotalExperienceForLevel(currentLevel + 1);
    const expInCurrentLevel = currentExp - totalExpForCurrentLevel;
    const expNeededForNextLevel = totalExpForNextLevel - totalExpForCurrentLevel;
    
    return expNeededForNextLevel - expInCurrentLevel;
  }

  // Award experience to a player and handle level ups
  async awardExperience(playerId, expAmount, source = 'unknown') {
    try {
      // Get current player data
      const playerResult = await db.query(
        'SELECT id, name, level, experience, max_health FROM players WHERE id = $1',
        [playerId]
      );

      if (playerResult.rows.length === 0) {
        throw new Error('Player not found');
      }

      const player = playerResult.rows[0];
      const newExperience = player.experience + expAmount;
      const newLevel = this.calculateLevelFromExperience(newExperience);
      const leveledUp = newLevel > player.level;

      const result = {
        expGained: expAmount,
        newExperience,
        newLevel,
        leveledUp,
        healthIncrease: 0,
        source
      };

      // Calculate health increase if leveled up
      if (leveledUp) {
        const levelsGained = newLevel - player.level;
        const healthIncrease = levelsGained * 20; // 20 HP per level
        const newMaxHealth = player.max_health + healthIncrease;

        // Update player with new level, experience, and health
        await db.query(
          `UPDATE players 
           SET level = $1, experience = $2, max_health = $3, health = $4 
           WHERE id = $5`,
          [newLevel, newExperience, newMaxHealth, newMaxHealth, playerId]
        );

        result.healthIncrease = healthIncrease;
        result.newMaxHealth = newMaxHealth;
        result.levelsGained = levelsGained;

        // Log the level up event
        await db.query(
          `INSERT INTO game_events (player_id, event_type, event_data, location_id) 
           VALUES ($1, $2, $3, (SELECT current_location_id FROM players WHERE id = $1))`,
          [playerId, 'level_up', JSON.stringify({
            oldLevel: player.level,
            newLevel: newLevel,
            expGained: expAmount,
            healthIncrease,
            source
          })]
        );
      } else {
        // Just update experience
        await db.query(
          'UPDATE players SET experience = $1 WHERE id = $2',
          [newExperience, playerId]
        );
      }

      // Log experience gain
      await db.query(
        `INSERT INTO game_events (player_id, event_type, event_data, location_id) 
         VALUES ($1, $2, $3, (SELECT current_location_id FROM players WHERE id = $1))`,
        [playerId, 'experience_gain', JSON.stringify({
          amount: expAmount,
          source,
          newTotal: newExperience
        })]
      );

      return result;
    } catch (error) {
      console.error('Award experience error:', error);
      throw error;
    }
  }

  // Get experience sources and their values
  getExperienceValues() {
    return {
      combat: {
        kill_npc: (npcLevel) => Math.max(10, npcLevel * 15),
        survive_combat: 5
      },
      exploration: {
        discover_location: 25,
        find_secret: 50
      },
      interaction: {
        complete_quest: (questLevel) => questLevel * 30,
        solve_puzzle: 20,
        successful_trade: 10
      },
      items: {
        craft_item: (itemLevel) => itemLevel * 5,
        use_rare_item: 15
      }
    };
  }

  // Get player level info for display
  async getPlayerLevelInfo(playerId) {
    try {
      const playerResult = await db.query(
        'SELECT level, experience, max_health FROM players WHERE id = $1',
        [playerId]
      );

      if (playerResult.rows.length === 0) {
        return null;
      }

      const player = playerResult.rows[0];
      const expToNext = this.getExperienceToNextLevel(player.experience, player.level);
      const expForCurrentLevel = this.getTotalExperienceForLevel(player.level);
      const expInCurrentLevel = player.experience - expForCurrentLevel;
      const expNeededForNextLevel = this.getExperienceRequired(player.level);

      return {
        level: player.level,
        totalExperience: player.experience,
        experienceInCurrentLevel: expInCurrentLevel,
        experienceNeededForNextLevel: expNeededForNextLevel,
        experienceToNextLevel: expToNext,
        maxHealth: player.max_health,
        progressPercent: Math.floor((expInCurrentLevel / expNeededForNextLevel) * 100)
      };
    } catch (error) {
      console.error('Get player level info error:', error);
      return null;
    }
  }
}

module.exports = new ExperienceService();