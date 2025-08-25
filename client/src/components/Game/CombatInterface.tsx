import React from 'react';
import { useGame } from '../../contexts/GameContext';

const CombatInterface: React.FC = () => {
  const { currentCombat, executeCombatAction, fleeCombat } = useGame();

  if (!currentCombat) {
    return null;
  }

  const handleAttack = () => {
    executeCombatAction({ type: 'attack' });
  };

  const handleFlee = () => {
    fleeCombat();
  };

  const isPlayerTurn = currentCombat.current_turn === 'player';
  const playerHealthPercent = (currentCombat.player_health / 100) * 100; // Assuming max health 100 for now
  const npcHealthPercent = (currentCombat.npc_health / 50) * 100; // Assuming NPC max health 50 for now

  return (
    <div className="combat-interface">
      <div className="combat-header">
        <h3>⚔️ Combat in Progress</h3>
        <div className="combat-status">
          {isPlayerTurn ? "Your turn!" : "Enemy's turn..."}
        </div>
      </div>

      <div className="combat-participants">
        <div className="combat-participant player">
          <div className="participant-info">
            <h4>You</h4>
            <div className="health-bar">
              <div className="health-fill" style={{ width: `${playerHealthPercent}%` }} />
              <span className="health-text">{currentCombat.player_health} HP</span>
            </div>
          </div>
        </div>

        <div className="combat-vs">VS</div>

        <div className="combat-participant npc">
          <div className="participant-info">
            <h4>Enemy</h4>
            <div className="health-bar npc-health">
              <div className="health-fill npc-health-fill" style={{ width: `${npcHealthPercent}%` }} />
              <span className="health-text">{currentCombat.npc_health} HP</span>
            </div>
          </div>
        </div>
      </div>

      <div className="combat-actions">
        <button 
          onClick={handleAttack}
          disabled={!isPlayerTurn}
          className="combat-btn attack-btn"
        >
          ⚔️ Attack
        </button>
        <button 
          onClick={handleFlee}
          disabled={!isPlayerTurn}
          className="combat-btn flee-btn"
        >
          🏃 Flee
        </button>
      </div>

      <div className="combat-info">
        <div className="turn-indicator">
          {isPlayerTurn ? (
            <span className="player-turn">🛡️ Choose your action</span>
          ) : (
            <span className="enemy-turn">⏳ Enemy is thinking...</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default CombatInterface;