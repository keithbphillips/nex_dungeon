import React, { useState } from 'react';
import { useGame } from '../../contexts/GameContext';

const LocationView: React.FC = () => {
  const { currentLocation, npcs, objects, otherPlayers, actionResponse, clearActionResponse, pickupItem, movePlayer, startCombat, currentCombat, performQuickAction } = useGame();
  const [pickingUp, setPickingUp] = useState<number | null>(null);
  const [attacking, setAttacking] = useState<number | null>(null);
  const [command, setCommand] = useState('');

  // Action responses now stay until manually closed

  const handlePickupItem = async (objectId: number) => {
    setPickingUp(objectId);
    try {
      await pickupItem(objectId);
    } catch (error) {
      console.error('Failed to pickup item:', error);
    } finally {
      setPickingUp(null);
    }
  };

  const handleMove = async (direction: string) => {
    const success = await movePlayer(direction);
    if (!success) {
      // Error handling is now done through the centralized action response system
    }
  };

  const handleAttackNPC = async (npcId: number) => {
    if (currentCombat) {
      return; // Already in combat
    }
    
    setAttacking(npcId);
    try {
      await startCombat(npcId);
    } catch (error) {
      console.error('Failed to start combat:', error);
    } finally {
      setAttacking(null);
    }
  };

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;

    const cmd = command.trim().toLowerCase();
    
    // Handle movement commands
    if (['north', 'south', 'east', 'west', 'n', 's', 'e', 'w'].includes(cmd)) {
      const direction = cmd.length === 1 ? 
        { 'n': 'north', 's': 'south', 'e': 'east', 'w': 'west' }[cmd] || cmd : cmd;
      handleMove(direction);
    }
    // Handle pickup commands with specific object matching
    else if (cmd.startsWith('get ') || cmd.startsWith('take ') || cmd.startsWith('pickup ')) {
      const target = cmd.replace(/^(get |take |pickup )/, '');
      const obj = objects.find(o => o.name.toLowerCase().includes(target));
      if (obj && obj.type === 'item' && obj.properties?.can_pickup) {
        handlePickupItem(obj.id);
        setCommand('');
        return;
      } else {
        // Let AI handle it if object not found or not pickupable
        await performQuickAction(command.trim());
      }
    }
    // Handle attack commands with specific NPC matching
    else if (cmd.startsWith('attack ') || cmd.startsWith('fight ')) {
      const target = cmd.replace(/^(attack |fight )/, '');
      const npc = npcs.find(n => n.name.toLowerCase().includes(target));
      if (npc && npc.stats?.hostile) {
        handleAttackNPC(npc.id);
        setCommand('');
        return;
      } else {
        // Let AI handle it if NPC not found or not hostile
        await performQuickAction(command.trim());
      }
    }
    // For all other commands, send the original command (preserving case and spacing) to AI
    else {
      await performQuickAction(command.trim());
    }
    
    setCommand('');
  };

  if (!currentLocation) {
    return (
      <div className="location-view">
        <div className="no-location">
          <p>Loading location...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="location-view">
      <div className="location-header">
        <h2>{currentLocation.name}</h2>
        <span className="location-type">{currentLocation.type}</span>
      </div>

      <div className="location-description">
        <p>{currentLocation.description}</p>
      </div>

      {actionResponse && (
        <div className="action-response">
          <p>{actionResponse}</p>
          <button onClick={clearActionResponse} className="close-response">×</button>
        </div>
      )}

      {currentLocation.environment_data && Object.keys(currentLocation.environment_data).length > 0 && (
        <div className="environment-info">
          <h4>Environment:</h4>
          <div className="environment-details">
            {currentLocation.environment_data.lighting && (
              <span className="env-tag">Lighting: {currentLocation.environment_data.lighting}</span>
            )}
            {currentLocation.environment_data.temperature && (
              <span className="env-tag">Temperature: {currentLocation.environment_data.temperature}</span>
            )}
            {currentLocation.environment_data.sounds && (
              <span className="env-tag">Sounds: {currentLocation.environment_data.sounds}</span>
            )}
          </div>
        </div>
      )}

      <div className="location-contents">
        {otherPlayers.length > 0 && (
          <div className="other-players">
            <h4>Other Players:</h4>
            <ul className="players-list">
              {otherPlayers.map((player) => (
                <li key={player.id} className="player-item">
                  <span className="player-name">{player.name}</span>
                  <span className="player-level">Level {player.level}</span>
                  {player.is_online && <span className="online-indicator">●</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {npcs.length > 0 && (
          <div className="npcs">
            <h4>Characters:</h4>
            <ul className="npcs-list">
              {npcs.map((npc) => {
                const isHostile = npc.stats && npc.stats.hostile;
                const canAttack = isHostile && !currentCombat;
                
                return (
                  <li key={npc.id} className={`npc-item ${isHostile ? 'hostile' : 'peaceful'}`}>
                    <div className="npc-info">
                      <div className="npc-header">
                        <span className="npc-name">{npc.name}</span>
                        {isHostile && <span className="hostile-indicator">⚔️</span>}
                        <span className="npc-level">Level {npc.stats?.level || 1}</span>
                      </div>
                      <p className="npc-description">{npc.description}</p>
                      {canAttack && (
                        <button
                          onClick={() => handleAttackNPC(npc.id)}
                          disabled={attacking === npc.id}
                          className="attack-npc-btn"
                        >
                          {attacking === npc.id ? 'Starting Combat...' : '⚔️ Attack'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {objects.length > 0 && (
          <div className="objects">
            <h4>Items:</h4>
            <ul className="objects-list">
              {objects.map((obj) => {
                const isPickupableItem = obj.type === 'item' && obj.properties?.can_pickup;
                const rarity = obj.properties?.rarity || 'common';
                const rarityColors: { [key: string]: string } = {
                  common: '#ffffff',
                  uncommon: '#1eff00',
                  rare: '#0070dd',
                  epic: '#a335ee',
                  legendary: '#ff8000'
                };
                
                return (
                  <li key={obj.id} className={`object-item ${isPickupableItem ? 'pickupable-item' : ''}`}>
                    <div className="object-header">
                      <span 
                        className="object-name" 
                        style={{ color: isPickupableItem ? rarityColors[rarity] : undefined }}
                      >
                        {obj.name}
                      </span>
                      <span className="object-type">{obj.type}</span>
                    </div>
                    <p className="object-description">{obj.description}</p>
                    {isPickupableItem && (
                      <button
                        onClick={() => handlePickupItem(obj.id)}
                        disabled={pickingUp === obj.id}
                        className="pickup-btn"
                      >
                        {pickingUp === obj.id ? 'Picking up...' : 'Pick Up'}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {npcs.length === 0 && objects.length === 0 && otherPlayers.length === 0 && (
          <div className="empty-location">
            <p>This area appears to be empty...</p>
          </div>
        )}
      </div>

      <div className="location-navigation">
        <h4>Exits:</h4>
        <div className="exits">
          {currentLocation.connections && Object.keys(currentLocation.connections).length > 0 ? (
            Object.keys(currentLocation.connections).map((direction) => (
              <button 
                key={direction} 
                className="exit-direction clickable"
                onClick={() => handleMove(direction)}
              >
                {direction}
              </button>
            ))
          ) : (
            <span className="no-exits">No visible exits</span>
          )}
        </div>
      </div>

      <div className="command-interface">
        <form onSubmit={handleCommandSubmit} className="command-form">
          <div className="command-input-container">
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="Enter command (e.g., 'look', 'north', 'get sword', 'attack goblin')..."
              className="command-input"
              disabled={currentCombat !== null}
            />
            <button 
              type="submit" 
              disabled={!command.trim() || currentCombat !== null}
              className="command-btn"
            >
              Execute
            </button>
          </div>
          {currentCombat && (
            <div className="command-disabled-notice">
              Command input disabled during combat. Use combat buttons above.
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

export default LocationView;