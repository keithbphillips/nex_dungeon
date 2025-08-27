import React, { useState, useEffect } from 'react';
import { InventoryItem, ItemType, ItemRarity } from '../../types';
import { gameAPI } from '../../services/api';
import ItemTooltip from './ItemTooltip';

interface InventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  onInventoryChange: () => void;
}

const InventoryModal: React.FC<InventoryModalProps> = ({ isOpen, onClose, inventory, onInventoryChange }) => {
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [filter, setFilter] = useState<ItemType | 'all'>('all');
  const [generating, setGenerating] = useState(false);
  const [tooltipItem, setTooltipItem] = useState<InventoryItem | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });

  // Load inventory when modal opens if it's empty
  useEffect(() => {
    if (isOpen && inventory.length === 0) {
      onInventoryChange();
    }
  }, [isOpen, inventory.length, onInventoryChange]);

  if (!isOpen) return null;

  const filteredInventory = filter === 'all' 
    ? inventory 
    : inventory.filter(item => item.type === filter);

  const getRarityColor = (rarity: ItemRarity): string => {
    switch (rarity) {
      case ItemRarity.COMMON: return '#ffffff';
      case ItemRarity.UNCOMMON: return '#1eff00';
      case ItemRarity.RARE: return '#0070dd';
      case ItemRarity.EPIC: return '#a335ee';
      case ItemRarity.LEGENDARY: return '#ff8000';
      default: return '#ffffff';
    }
  };

  const generateItem = async (itemType: string = 'random') => {
    setGenerating(true);
    try {
      const response = await gameAPI.generateItem(itemType, true); // true = addToInventory
      if (response.success) {
        onInventoryChange();
      }
    } catch (error) {
      console.error('Failed to generate item:', error);
    } finally {
      setGenerating(false);
    }
  };

  const handleItemClick = (item: InventoryItem) => {
    setSelectedItem(item);
  };

  const handleUseItem = async () => {
    if (!selectedItem) return;
    
    try {
      const response = await gameAPI.useItem((selectedItem as any).instance_id || selectedItem.id);
      if (response.success) {
        onInventoryChange();
        setSelectedItem(null);
      }
    } catch (error) {
      console.error('Failed to use item:', error);
    }
  };

  const handleEquipItem = async (slot: string) => {
    if (!selectedItem) return;
    
    try {
      const response = await gameAPI.equipItem((selectedItem as any).instance_id || selectedItem.id, slot);
      if (response.success) {
        onInventoryChange();
        setSelectedItem(null);
      }
    } catch (error) {
      console.error('Failed to equip item:', error);
    }
  };

  const getItemActions = (item: InventoryItem) => {
    const actions = [];
    
    if (item.type === ItemType.CONSUMABLE) {
      actions.push(
        <button key="use" onClick={handleUseItem} className="item-action use">
          Use
        </button>
      );
    }
    
    if (item.type === ItemType.WEAPON || item.type === ItemType.ARMOR) {
      const slot = item.category === 'sword' || item.category === 'axe' ? 'main_hand' :
                   item.category === 'helmet' ? 'head' :
                   item.category === 'chest' ? 'chest' :
                   item.category === 'legs' ? 'legs' :
                   item.category === 'boots' ? 'feet' :
                   item.category === 'gloves' ? 'hands' :
                   item.category === 'shield' ? 'off_hand' : 'main_hand';
      
      actions.push(
        <button 
          key="equip" 
          onClick={() => handleEquipItem(slot)} 
          className={`item-action ${item.equipped ? 'unequip' : 'equip'}`}
        >
          {item.equipped ? 'Unequip' : 'Equip'}
        </button>
      );
    }
    
    return actions;
  };

  const handleMouseEnter = (item: InventoryItem, event: React.MouseEvent) => {
    setTooltipItem(item);
    setTooltipPosition({ x: event.clientX, y: event.clientY });
  };

  const handleMouseLeave = () => {
    setTooltipItem(null);
  };

  const getDurabilityColor = (durability: number) => {
    if (durability >= 75) return '#4caf50'; // Green
    if (durability >= 50) return '#ff9800'; // Orange
    if (durability >= 25) return '#f44336'; // Red
    return '#9e9e9e'; // Grey
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="inventory-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Inventory</h2>
          <button onClick={onClose} className="modal-close">×</button>
        </div>

        <div className="inventory-controls">
          <select 
            value={filter} 
            onChange={(e) => setFilter(e.target.value as ItemType | 'all')}
            className="item-filter"
          >
            <option value="all">All Items</option>
            <option value={ItemType.WEAPON}>Weapons</option>
            <option value={ItemType.ARMOR}>Armor</option>
            <option value={ItemType.CONSUMABLE}>Consumables</option>
            <option value={ItemType.MATERIAL}>Materials</option>
            <option value={ItemType.TOOL}>Tools</option>
            <option value={ItemType.CONTAINER}>Containers</option>
            <option value={ItemType.MISC}>Miscellaneous</option>
          </select>
        </div>

        <div className="inventory-content">
          <div className="inventory-grid">
            {filteredInventory.map((item) => {
              const durability = item.condition_durability || 100;
              const isUsable = durability > 10;
              
              return (
                <div
                  key={item.id}
                  className={`inventory-slot ${selectedItem?.id === item.id ? 'selected' : ''} ${item.equipped ? 'equipped' : ''} ${!isUsable ? 'unusable' : ''}`}
                  onClick={() => handleItemClick(item)}
                  onMouseEnter={(e) => handleMouseEnter(item, e)}
                  onMouseLeave={handleMouseLeave}
                  style={{ borderColor: getRarityColor(item.rarity) }}
                >
                  <div className="item-icon">
                    {item.type.charAt(0).toUpperCase()}
                  </div>
                  <div className="item-info">
                    <div className="item-name" style={{ color: getRarityColor(item.rarity) }}>
                      {item.name}
                    </div>
                    {item.quantity > 1 && (
                      <div className="item-quantity">{item.quantity}</div>
                    )}
                    {item.equipped && (
                      <div className="equipped-indicator">E</div>
                    )}
                    {item.type !== 'consumable' && (
                      <div 
                        className="durability-bar"
                        style={{ backgroundColor: getDurabilityColor(durability) }}
                      >
                        <div 
                          className="durability-fill"
                          style={{ 
                            width: `${durability}%`,
                            backgroundColor: getDurabilityColor(durability)
                          }}
                        />
                      </div>
                    )}
                    {!isUsable && item.type !== 'consumable' && (
                      <div className="broken-overlay">BROKEN</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedItem && (
            <div className="item-details">
              <div className="item-detail-header">
                <h4 style={{ color: getRarityColor(selectedItem.rarity) }}>
                  {selectedItem.name}
                </h4>
                <span className="item-type">{selectedItem.type}</span>
              </div>
              <p className="item-description">{selectedItem.description}</p>
              
              <div className="item-stats">
                {selectedItem.properties.damage && (
                  <div className="stat">Damage: {selectedItem.properties.damage}</div>
                )}
                {selectedItem.properties.defense && (
                  <div className="stat">Defense: {selectedItem.properties.defense}</div>
                )}
                <div className="stat">Weight: {selectedItem.weight}</div>
                <div className="stat">Value: {selectedItem.value} gold</div>
              </div>

              <div className="item-actions">
                {getItemActions(selectedItem)}
              </div>
            </div>
          )}
        </div>

        <div className="inventory-footer">
          <button 
            onClick={() => generateItem()} 
            disabled={generating}
            className="generate-item-btn"
          >
            {generating ? 'Generating...' : 'Generate Item'}
          </button>
          <div className="item-type-buttons">
            <button onClick={() => generateItem('weapon')} disabled={generating} className="gen-weapon">
              Weapon
            </button>
            <button onClick={() => generateItem('armor')} disabled={generating} className="gen-armor">
              Armor
            </button>
            <button onClick={() => generateItem('consumable')} disabled={generating} className="gen-consumable">
              Potion
            </button>
          </div>
        </div>

        <ItemTooltip 
          item={tooltipItem!}
          isVisible={!!tooltipItem}
          position={tooltipPosition}
        />
      </div>
    </div>
  );
};

export default InventoryModal;