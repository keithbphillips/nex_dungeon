import React, { useState, useEffect } from 'react';
import { gameAPI } from '../../services/api';

interface CharacterClass {
  id: string;
  name: string;
  description: string;
  baseStats: {
    strength: number;
    dexterity: number;
    intelligence: number;
    constitution: number;
  };
  bonuses: any;
  abilities: string[];
  preferredWeapons: string[];
  icon: string;
}

interface CharacterClassSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onClassSelected: (className: string) => void;
}

const CharacterClassSelector: React.FC<CharacterClassSelectorProps> = ({
  isOpen,
  onClose,
  onClassSelected
}) => {
  const [classes, setClasses] = useState<CharacterClass[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadClasses();
    }
  }, [isOpen]);

  const loadClasses = async () => {
    try {
      setLoading(true);
      const response = await gameAPI.getCharacterClasses();
      setClasses(response);
      if (response.length > 0) {
        setSelectedClass(response[0].id);
      }
    } catch (error: any) {
      setError('Failed to load character classes');
      console.error('Load classes error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedClass) return;

    try {
      setLoading(true);
      const response = await gameAPI.setPlayerClass(selectedClass);
      if (response.success) {
        onClassSelected(selectedClass);
        onClose();
      }
    } catch (error: any) {
      setError(error.response?.data?.error || 'Failed to set character class');
      console.error('Set class error:', error);
    } finally {
      setLoading(false);
    }
  };


  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div className="class-selector-modal">
        <div className="modal-header">
          <h2>Choose Your Character Class</h2>
        </div>

        <div className="class-selector-content">
          {loading && <div className="loading">Loading classes...</div>}
          
          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          {!loading && !error && (
            <>
              <div className="class-list">
                {classes.map((characterClass) => (
                  <div
                    key={characterClass.id}
                    className={`class-option ${selectedClass === characterClass.id ? 'selected' : ''}`}
                    onClick={() => setSelectedClass(characterClass.id)}
                  >
                    <div className="class-icon">{characterClass.icon}</div>
                    <div className="class-info">
                      <h3>{characterClass.name}</h3>
                      <p>{characterClass.description}</p>
                      
                      <div className="class-stats">
                        <h4>Base Stats:</h4>
                        <div className="stats-grid">
                          <div className="stat">
                            <span className="stat-name">STR:</span>
                            <span className="stat-value">{characterClass.baseStats.strength}</span>
                          </div>
                          <div className="stat">
                            <span className="stat-name">DEX:</span>
                            <span className="stat-value">{characterClass.baseStats.dexterity}</span>
                          </div>
                          <div className="stat">
                            <span className="stat-name">INT:</span>
                            <span className="stat-value">{characterClass.baseStats.intelligence}</span>
                          </div>
                          <div className="stat">
                            <span className="stat-name">CON:</span>
                            <span className="stat-value">{characterClass.baseStats.constitution}</span>
                          </div>
                        </div>
                      </div>

                      <div className="class-abilities">
                        <h4>Abilities:</h4>
                        <div className="abilities-list">
                          {characterClass.abilities.map((ability, index) => (
                            <span key={index} className="ability-tag">
                              {ability.replace(/_/g, ' ')}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="preferred-weapons">
                        <h4>Preferred Weapons:</h4>
                        <div className="weapons-list">
                          {characterClass.preferredWeapons.map((weapon, index) => (
                            <span key={index} className="weapon-tag">
                              {weapon}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="class-selector-actions">
                <button
                  onClick={handleConfirm}
                  disabled={!selectedClass || loading}
                  className="confirm-btn"
                >
                  {loading ? 'Setting Class...' : 'Confirm Selection'}
                </button>
                <button
                  onClick={onClose}
                  disabled={loading}
                  className="cancel-btn"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CharacterClassSelector;