import React from 'react';
import { InventoryItem } from '../../types';

interface ItemTooltipProps {
  item: InventoryItem;
  isVisible: boolean;
  position: { x: number; y: number };
}

const ItemTooltip: React.FC<ItemTooltipProps> = ({ item, isVisible, position }) => {
  if (!isVisible) return null;

  const getRarityColor = (rarity: string) => {
    const colors = {
      common: '#ffffff',
      uncommon: '#1eff00',
      rare: '#0070dd',
      epic: '#a335ee',
      legendary: '#ff8000'
    };
    return colors[rarity as keyof typeof colors] || '#ffffff';
  };

  const getDurabilityColor = (durability: number) => {
    if (durability >= 75) return '#4caf50'; // Green
    if (durability >= 50) return '#ff9800'; // Orange
    if (durability >= 25) return '#f44336'; // Red
    return '#9e9e9e'; // Grey
  };

  const getConditionLabel = (durability: number) => {
    if (durability >= 90) return 'Excellent';
    if (durability >= 75) return 'Good';
    if (durability >= 50) return 'Fair';
    if (durability >= 25) return 'Poor';
    if (durability >= 10) return 'Very Poor';
    if (durability > 0) return 'Broken';
    return 'Destroyed';
  };

  const formatStatBonus = (value: number) => {
    return value > 0 ? `+${value}` : `${value}`;
  };

  const durability = item.condition_durability || 100;
  const isUsable = durability > 10;

  return (
    <div 
      className="item-tooltip"
      style={{
        position: 'fixed',
        left: position.x + 10,
        top: position.y - 10,
        zIndex: 1000,
        pointerEvents: 'none'
      }}
    >
      <div className="tooltip-header">
        <div 
          className="item-name"
          style={{ color: getRarityColor(item.rarity) }}
        >
          {item.name}
          {item.equipped && <span className="equipped-indicator"> (Equipped)</span>}
        </div>
        <div className="item-type">{item.category} • {item.rarity}</div>
      </div>

      {item.description && (
        <div className="tooltip-description">
          {item.description}
        </div>
      )}

      <div className="tooltip-stats">
        {/* Durability */}
        {item.type !== 'consumable' && (
          <div className="stat-row durability-row">
            <span className="stat-label">Durability:</span>
            <div className="durability-info">
              <span 
                className="durability-value"
                style={{ color: getDurabilityColor(durability) }}
              >
                {durability}% ({getConditionLabel(durability)})
              </span>
              {!isUsable && (
                <span className="unusable-warning"> - UNUSABLE</span>
              )}
            </div>
          </div>
        )}

        {/* Damage */}
        {item.properties?.damage && (
          <div className="stat-row">
            <span className="stat-label">Damage:</span>
            <span className="stat-value damage-value">
              {item.properties.damage}
              {!isUsable && <span className="reduced-stat"> (-50%)</span>}
            </span>
          </div>
        )}

        {/* Defense */}
        {item.properties?.defense && (
          <div className="stat-row">
            <span className="stat-label">Defense:</span>
            <span className="stat-value defense-value">
              {item.properties.defense}
              {!isUsable && <span className="reduced-stat"> (-50%)</span>}
            </span>
          </div>
        )}

        {/* Stat Bonuses */}
        {item.properties?.stat_bonuses && Object.keys(item.properties.stat_bonuses).length > 0 && (
          <div className="stat-bonuses">
            <div className="stat-section-title">Bonuses:</div>
            {Object.entries(item.properties.stat_bonuses).map(([stat, value]) => (
              <div key={stat} className="stat-row">
                <span className="stat-label">{stat.charAt(0).toUpperCase() + stat.slice(1)}:</span>
                <span className="stat-value bonus-value">
                  {formatStatBonus(Number(value))}
                  {!isUsable && <span className="reduced-stat"> (disabled)</span>}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Requirements */}
        {item.requirements && (
          <div className="requirements">
            <div className="stat-section-title">Requirements:</div>
            {item.requirements.level && (
              <div className="requirement-row">
                <span className="requirement-label">Level:</span>
                <span className="requirement-value">{item.requirements.level}</span>
              </div>
            )}
            {item.requirements.stats && Object.entries(item.requirements.stats).map(([stat, value]) => (
              <div key={stat} className="requirement-row">
                <span className="requirement-label">{stat.charAt(0).toUpperCase() + stat.slice(1)}:</span>
                <span className="requirement-value">{value}</span>
              </div>
            ))}
          </div>
        )}

        {/* Item Info */}
        <div className="item-info">
          {item.stackable && item.quantity > 1 && (
            <div className="info-row">
              <span className="info-label">Quantity:</span>
              <span className="info-value">{item.quantity}</span>
            </div>
          )}
          
          <div className="info-row">
            <span className="info-label">Weight:</span>
            <span className="info-value">{item.weight} kg</span>
          </div>
          
          <div className="info-row">
            <span className="info-label">Value:</span>
            <span className="info-value">{item.value} gold</span>
          </div>
        </div>

        {/* Special Properties */}
        {item.properties && Object.keys(item.properties).some(key => 
          !['damage', 'defense', 'stat_bonuses', 'durability', 'max_durability'].includes(key)
        ) && (
          <div className="special-properties">
            <div className="stat-section-title">Special Properties:</div>
            {Object.entries(item.properties).map(([key, value]) => {
              if (['damage', 'defense', 'stat_bonuses', 'durability', 'max_durability'].includes(key)) {
                return null;
              }
              return (
                <div key={key} className="property-row">
                  <span className="property-label">{key.replace(/_/g, ' ')}:</span>
                  <span className="property-value">{String(value)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Repair suggestion */}
      {durability < 75 && item.type !== 'consumable' && (
        <div className="tooltip-footer">
          <div className="repair-suggestion">
            {durability <= 10 ? '⚠️ Item needs repair to be usable' : '🔧 Consider repairing this item'}
          </div>
        </div>
      )}
    </div>
  );
};

export default ItemTooltip;