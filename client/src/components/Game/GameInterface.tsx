import React, { useEffect, useState } from 'react';
import { useGame } from '../../contexts/GameContext';
import { useAuth } from '../../contexts/AuthContext';
import LocationView from './LocationView';
import ChatPanel from './ChatPanel';
import PlayerInfo from './PlayerInfo';
import GameActions from './GameActions';
import InventoryModal from './InventoryModal';
import CombatInterface from './CombatInterface';

const GameInterface: React.FC = () => {
  const { loadLocation, currentLocation, loading, error, inventory, loadInventory, currentCombat } = useGame();
  const { player, logout } = useAuth();
  const [inventoryOpen, setInventoryOpen] = useState(false);

  useEffect(() => {
    if (player && !currentLocation) {
      loadLocation();
    }
  }, [player, currentLocation, loadLocation]);

  if (loading && !currentLocation) {
    return (
      <div className="game-interface loading">
        <div className="loading-spinner">Loading your adventure...</div>
      </div>
    );
  }

  if (error && !currentLocation) {
    return (
      <div className="game-interface error">
        <div className="error-panel">
          <h2>Connection Error</h2>
          <p>{error}</p>
          <button onClick={() => loadLocation()} className="retry-btn">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="game-interface">
      <header className="game-header">
        <h1>Nex Dungeon</h1>
        <div className="header-actions">
          <span className="player-name">Welcome, {player?.name}</span>
          <button onClick={logout} className="logout-btn">
            Logout
          </button>
        </div>
      </header>

      <div className="game-content">
        <div className="left-panel">
          <PlayerInfo />
          {currentCombat && <CombatInterface />}
          <GameActions onOpenInventory={() => setInventoryOpen(true)} />
        </div>

        <div className="main-panel">
          <LocationView />
          {error && (
            <div className="error-banner">
              {error}
            </div>
          )}
        </div>

        <div className="right-panel">
          <ChatPanel />
        </div>
      </div>

      <InventoryModal
        isOpen={inventoryOpen}
        onClose={() => setInventoryOpen(false)}
        inventory={inventory}
        onInventoryChange={loadInventory}
      />
    </div>
  );
};

export default GameInterface;