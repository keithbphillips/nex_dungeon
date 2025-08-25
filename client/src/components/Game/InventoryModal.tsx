import React, { useState } from 'react';
import { InventoryItem, ItemType, ItemRarity } from '../../types';
import { gameAPI } from '../../services/api';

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
      const response = await gameAPI.generateItem(itemType);
      if (response.success) {
        // Items are generated directly into inventory for testing purposes
        // In real gameplay, they would appear in the room first
        await gameAPI.pickupItem(response.item.id);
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
      const response = await gameAPI.useItem(selectedItem.id);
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
      const response = await gameAPI.equipItem(selectedItem.id, slot);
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
            {filteredInventory.map((item) => (
              <div
                key={item.id}
                className={`inventory-slot ${selectedItem?.id === item.id ? 'selected' : ''} ${item.equipped ? 'equipped' : ''}`}
                onClick={() => handleItemClick(item)}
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
                </div>
              </div>
            ))}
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
      </div>
    </div>
  );
};

export default InventoryModal;