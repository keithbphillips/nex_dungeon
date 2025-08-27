import React, { useState } from 'react';
import { useGame } from '../../contexts/GameContext';

interface GameActionsProps {
  onOpenInventory: () => void;
  onOpenClassSelector: () => void;
}

const GameActions: React.FC<GameActionsProps> = ({ onOpenInventory, onOpenClassSelector }) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const { 
    currentLocation, 
    generateLocation, 
    generateNPC, 
    loadLocation,
    performQuickAction
  } = useGame();

  const handleQuickAction = async (action: string) => {
    await performQuickAction(action);
  };

  const handleGenerateLocation = async () => {
    setIsGenerating(true);
    try {
      await generateLocation('dungeon');
    } catch (error) {
      console.error('Generate location error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateNPC = async () => {
    if (!currentLocation) return;
    
    setIsGenerating(true);
    try {
      await generateNPC(currentLocation.id);
    } catch (error) {
      console.error('Generate NPC error:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  if (!currentLocation) {
    return (
      <div className="game-actions">
        <div className="actions-header">
          <h3>Actions</h3>
        </div>
        <div className="no-actions">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="game-actions">
      <div className="actions-header">
        <h3>Actions</h3>
      </div>

      <div className="world-actions">
        <h4>World Actions:</h4>
        <div className="action-buttons">
          <button 
            onClick={handleGenerateLocation}
            disabled={isGenerating}
            className="generate-btn"
          >
            {isGenerating ? 'Generating...' : 'Generate New Area'}
          </button>
          
          <button 
            onClick={handleGenerateNPC}
            disabled={isGenerating}
            className="generate-btn"
          >
            {isGenerating ? 'Generating...' : 'Generate NPC'}
          </button>

          <button 
            onClick={() => loadLocation()}
            className="refresh-btn"
          >
            Refresh Location
          </button>
        </div>
      </div>

      <div className="quick-actions">
        <h4>Quick Actions:</h4>
        <div className="quick-buttons">
          <button 
            className="action-btn" 
            onClick={() => handleQuickAction('look')}
          >
            Look Around
          </button>
          <button 
            className="action-btn" 
            onClick={() => handleQuickAction('search')}
          >
            Search
          </button>
          <button 
            className="action-btn" 
            onClick={() => handleQuickAction('rest')}
          >
            Rest
          </button>
          <button 
            className="action-btn inventory-btn" 
            onClick={onOpenInventory}
          >
            Inventory
          </button>
          <button 
            className="action-btn class-btn" 
            onClick={onOpenClassSelector}
          >
            Choose Class
          </button>
        </div>
      </div>

    </div>
  );
};

export default GameActions;