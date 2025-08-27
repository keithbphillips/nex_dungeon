import React from 'react';
import { useAuth } from '../../contexts/AuthContext';

const PlayerInfo: React.FC = () => {
  const { player } = useAuth();

  if (!player) {
    return (
      <div className="player-info">
        <div className="no-player">
          <p>Loading player information...</p>
        </div>
      </div>
    );
  }

  const healthPercentage = (player.health / player.max_health) * 100;

  return (
    <div className="player-info">
      <div className="player-header">
        <h3>{player.name}</h3>
        <div className="player-level-class">
          <span className="player-level">Level {player.level}</span>
          {player.character_class && (
            <span className="player-class">
              {player.character_class.charAt(0).toUpperCase() + player.character_class.slice(1)}
            </span>
          )}
        </div>
      </div>

      <div className="player-stats">
        <div className="health-bar">
          <label>Health:</label>
          <div className="bar-container">
            <div 
              className="health-fill" 
              style={{ width: `${healthPercentage}%` }}
            />
            <span className="health-text">
              {player.health}/{player.max_health}
            </span>
          </div>
        </div>

        {player.levelInfo && (
          <div className="experience-section">
            <div className="experience-bar">
              <label>Experience:</label>
              <div className="bar-container">
                <div 
                  className="exp-fill" 
                  style={{ width: `${player.levelInfo.progressPercent}%` }}
                />
                <span className="exp-text">
                  {player.levelInfo.experienceInCurrentLevel}/{player.levelInfo.experienceNeededForNextLevel}
                </span>
              </div>
            </div>
            <div className="exp-details">
              <span className="total-exp">Total: {player.levelInfo.totalExperience}</span>
              <span className="exp-to-next">To next: {player.levelInfo.experienceToNextLevel}</span>
            </div>
          </div>
        )}

        <div className="attributes">
          <h4>Attributes:</h4>
          <div className="stats-grid">
            <div className="stat-item">
              <span className="stat-name">STR:</span>
              <span className="stat-value">{player.stats.strength}</span>
            </div>
            <div className="stat-item">
              <span className="stat-name">DEX:</span>
              <span className="stat-value">{player.stats.dexterity}</span>
            </div>
            <div className="stat-item">
              <span className="stat-name">INT:</span>
              <span className="stat-value">{player.stats.intelligence}</span>
            </div>
            <div className="stat-item">
              <span className="stat-name">CON:</span>
              <span className="stat-value">{player.stats.constitution}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlayerInfo;