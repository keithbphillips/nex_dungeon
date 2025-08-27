import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { GameState, Location, NPC, GameObject, Player, GameMessage, InventoryItem, CombatSession, CombatAction, CombatLogEntry } from '../types';
import { gameAPI } from '../services/api';
import socketService from '../services/socket';
import { useAuth } from './AuthContext';

interface GameContextType extends GameState {
  loadLocation: (locationId?: number) => Promise<void>;
  generateLocation: (theme?: string, connectedTo?: number) => Promise<Location | null>;
  generateNPC: (locationId: number) => Promise<NPC | null>;
  movePlayer: (direction: string) => Promise<boolean>;
  talkToNPC: (npcId: number, message: string) => Promise<string | null>;
  sendChatMessage: (message: string) => void;
  // Inventory management
  inventory: InventoryItem[];
  loadInventory: () => Promise<void>;
  generateItem: (itemType?: string) => Promise<InventoryItem | null>;
  pickupItem: (objectId: number) => Promise<boolean>;
  useItem: (itemId: number) => Promise<boolean>;
  equipItem: (itemId: number, slot: string) => Promise<boolean>;
  // Quick actions
  performQuickAction: (action: string) => Promise<boolean>;
  // Action responses
  actionResponse: string | null;
  clearActionResponse: () => void;
  // Combat system
  currentCombat: CombatSession | null;
  startCombat: (npcId: number) => Promise<CombatSession | null>;
  executeCombatAction: (action: CombatAction) => Promise<boolean>;
  fleeCombat: () => Promise<boolean>;
  loadCurrentCombat: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

type GameAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_LOCATION_DATA'; payload: { location: Location; npcs: NPC[]; objects: GameObject[]; otherPlayers: Player[] } }
  | { type: 'ADD_MESSAGE'; payload: GameMessage }
  | { type: 'PLAYER_JOINED'; payload: { username: string; playerId: number; message: string } }
  | { type: 'PLAYER_LEFT'; payload: { username: string; playerId: number; message: string } }
  | { type: 'UPDATE_OTHER_PLAYERS'; payload: Player[] }
  | { type: 'SET_CONNECTION_STATUS'; payload: boolean }
  | { type: 'ADD_NPC'; payload: NPC }
  | { type: 'CLEAR_MESSAGES' }
  | { type: 'SET_INVENTORY'; payload: InventoryItem[] }
  | { type: 'ADD_INVENTORY_ITEM'; payload: InventoryItem }
  | { type: 'REMOVE_INVENTORY_ITEM'; payload: number }
  | { type: 'UPDATE_INVENTORY_ITEM'; payload: { id: number; updates: Partial<InventoryItem> } }
  | { type: 'SET_ACTION_RESPONSE'; payload: string | null }
  | { type: 'CLEAR_ACTION_RESPONSE' }
  | { type: 'SET_CURRENT_COMBAT'; payload: CombatSession | null }
  | { type: 'UPDATE_COMBAT_SESSION'; payload: Partial<CombatSession> };

let messageCounter = 0;

const generateMessageId = () => {
  return Date.now() + (messageCounter++);
};

const initialState: GameState & { loading: boolean; error: string | null; inventory: InventoryItem[]; actionResponse: string | null; currentCombat: CombatSession | null } = {
  currentLocation: null,
  npcs: [],
  objects: [],
  otherPlayers: [],
  messages: [],
  isConnected: false,
  inventory: [],
  loading: false,
  error: null,
  actionResponse: null,
  currentCombat: null,
};

const gameReducer = (state: typeof initialState, action: GameAction): typeof initialState => {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_LOCATION_DATA':
      return {
        ...state,
        currentLocation: action.payload.location,
        npcs: action.payload.npcs,
        objects: action.payload.objects,
        otherPlayers: action.payload.otherPlayers,
        loading: false,
        error: null,
      };
    case 'ADD_MESSAGE':
      return {
        ...state,
        messages: [...state.messages.slice(-49), action.payload], // Keep last 50 messages
      };
    case 'PLAYER_JOINED':
      return {
        ...state,
        messages: [...state.messages.slice(-49), {
          id: generateMessageId(),
          username: 'System',
          playerId: 0,
          message: action.payload.message,
          type: 'system',
          timestamp: new Date().toISOString(),
          locationId: state.currentLocation?.id || 0,
        } as GameMessage],
      };
    case 'PLAYER_LEFT':
      return {
        ...state,
        messages: [...state.messages.slice(-49), {
          id: generateMessageId(),
          username: 'System',
          playerId: 0,
          message: action.payload.message,
          type: 'system',
          timestamp: new Date().toISOString(),
          locationId: state.currentLocation?.id || 0,
        } as GameMessage],
        otherPlayers: state.otherPlayers.filter(p => p.id !== action.payload.playerId),
      };
    case 'UPDATE_OTHER_PLAYERS':
      return { ...state, otherPlayers: action.payload };
    case 'SET_CONNECTION_STATUS':
      return { ...state, isConnected: action.payload };
    case 'ADD_NPC':
      return { ...state, npcs: [...state.npcs, action.payload] };
    case 'CLEAR_MESSAGES':
      return { ...state, messages: [] };
    case 'SET_INVENTORY':
      return { ...state, inventory: action.payload };
    case 'ADD_INVENTORY_ITEM':
      return { ...state, inventory: [...state.inventory, action.payload] };
    case 'REMOVE_INVENTORY_ITEM':
      return { 
        ...state, 
        inventory: state.inventory.filter(item => item.id !== action.payload) 
      };
    case 'UPDATE_INVENTORY_ITEM':
      return {
        ...state,
        inventory: state.inventory.map(item =>
          item.id === action.payload.id
            ? { ...item, ...action.payload.updates }
            : item
        )
      };
    case 'SET_ACTION_RESPONSE':
      return { ...state, actionResponse: action.payload };
    case 'CLEAR_ACTION_RESPONSE':
      return { ...state, actionResponse: null };
    case 'SET_CURRENT_COMBAT':
      return { ...state, currentCombat: action.payload };
    case 'UPDATE_COMBAT_SESSION':
      return { 
        ...state, 
        currentCombat: state.currentCombat 
          ? { ...state.currentCombat, ...action.payload }
          : null 
      };
    default:
      return state;
  }
};

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const { isAuthenticated, token, user } = useAuth();

  const loadLocation = useCallback(async (locationId?: number) => {
    if (!isAuthenticated) return;
    
    dispatch({ type: 'SET_LOADING', payload: true });
    dispatch({ type: 'SET_ERROR', payload: null });
    
    try {
      const locationData = await gameAPI.getLocation(locationId);
      dispatch({
        type: 'SET_LOCATION_DATA',
        payload: locationData,
      });
      
      socketService.requestLocationUpdate();
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to load location';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, [isAuthenticated]);

  const generateLocation = async (theme: string = 'dungeon', connectedTo?: number): Promise<Location | null> => {
    if (!isAuthenticated) return null;
    
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await gameAPI.generateLocation(theme, connectedTo);
      if (response.success) {
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: `Generated new area: ${response.location.name}!` });
        await loadLocation(); // Refresh current location to show new exits
        return response.location;
      }
      throw new Error('Failed to generate location');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to generate location';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: 'Failed to generate new location' });
      return null;
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const generateNPC = async (locationId: number): Promise<NPC | null> => {
    if (!isAuthenticated) return null;
    
    try {
      const response = await gameAPI.generateNPC(locationId);
      if (response.success) {
        dispatch({ type: 'ADD_NPC', payload: response.npc });
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: `Generated new NPC: ${response.npc.name}!` });
        return response.npc;
      }
      throw new Error('Failed to generate NPC');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to generate NPC';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: 'Failed to generate NPC' });
      return null;
    }
  };

  const movePlayer = async (direction: string): Promise<boolean> => {
    if (!isAuthenticated) return false;
    
    try {
      const response = await gameAPI.movePlayer(direction);
      if (response.success) {
        // Handle experience gain and level up notifications
        if (response.expGained && response.expGained > 0) {
          dispatch({ 
            type: 'SET_ACTION_RESPONSE', 
            payload: `You gained ${response.expGained} experience!${
              response.newLocation ? ' (New location discovered!)' : ''
            }` 
          });
        }
        
        if (response.leveledUp) {
          dispatch({ 
            type: 'SET_ACTION_RESPONSE', 
            payload: `🎉 Level Up! You are now level ${response.newLevel}!` 
          });
        }
        
        socketService.notifyPlayerMoved(response.newLocationId);
        return true;
      }
      return false;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to move';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return false;
    }
  };

  const talkToNPC = async (npcId: number, message: string): Promise<string | null> => {
    if (!isAuthenticated) return null;
    
    try {
      const response = await gameAPI.talkToNPC(npcId, message);
      if (response.success) {
        dispatch({
          type: 'ADD_MESSAGE',
          payload: {
            id: generateMessageId(),
            username: 'NPC',
            playerId: 0,
            message: response.npcResponse,
            type: 'chat',
            timestamp: new Date().toISOString(),
            locationId: state.currentLocation?.id || 0,
          },
        });
        return response.npcResponse;
      }
      return null;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to talk to NPC';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return null;
    }
  };

  const sendChatMessage = (message: string) => {
    if (socketService.isConnected()) {
      socketService.sendMessage(message, 'chat');
    }
  };

  const loadInventory = useCallback(async () => {
    if (!isAuthenticated) return;
    
    try {
      const inventoryData = await gameAPI.getInventory();
      dispatch({ type: 'SET_INVENTORY', payload: inventoryData.inventory });
    } catch (error: any) {
      console.error('Failed to load inventory:', error);
      dispatch({ type: 'SET_ERROR', payload: 'Failed to load inventory' });
    }
  }, [isAuthenticated]);

  const pickupItem = async (objectId: number): Promise<boolean> => {
    if (!isAuthenticated) return false;
    
    try {
      const response = await gameAPI.pickupItem(objectId);
      if (response.success) {
        // Refresh location to remove the picked up item
        await loadLocation();
        // Refresh inventory to show the new item
        await loadInventory();
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: response.message || 'Item picked up successfully!' });
        return true;
      }
      return false;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to pickup item';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return false;
    }
  };

  const performQuickAction = async (action: string): Promise<boolean> => {
    if (!isAuthenticated) return false;
    
    try {
      const response = await gameAPI.performAction(action);
      if (response.success) {
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: response.message });
        // If the action affects the location (like search), reload it
        if (action === 'search') {
          await loadLocation();
        }
        return true;
      }
      return false;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || `Failed to ${action}`;
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: errorMessage });
      return false;
    }
  };

  const generateItem = async (itemType: string = 'random'): Promise<InventoryItem | null> => {
    if (!isAuthenticated) return null;
    
    dispatch({ type: 'SET_LOADING', payload: true });
    
    try {
      const response = await gameAPI.generateItem(itemType);
      if (response.success) {
        // Auto-pickup the generated item
        await gameAPI.pickupItem(response.item.id);
        // Reload inventory and location to reflect changes
        await loadInventory();
        await loadLocation();
        // Set action response
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: `Generated and picked up ${response.item.name}!` });
        return response.item;
      }
      throw new Error('Failed to generate item');
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to generate item';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return null;
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const useItem = async (itemId: number): Promise<boolean> => {
    if (!isAuthenticated) return false;
    
    try {
      const response = await gameAPI.useItem(itemId);
      if (response.success) {
        await loadInventory(); // Reload to update quantities
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: response.message || 'Item used successfully!' });
        return true;
      }
      return false;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to use item';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return false;
    }
  };

  const equipItem = async (itemId: number, slot: string): Promise<boolean> => {
    if (!isAuthenticated) return false;
    
    try {
      const response = await gameAPI.equipItem(itemId, slot);
      if (response.success) {
        await loadInventory(); // Reload to update equipped status
        dispatch({ type: 'SET_ACTION_RESPONSE', payload: response.message || 'Item equipped successfully!' });
        return true;
      }
      return false;
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || 'Failed to equip item';
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      return false;
    }
  };

  const clearActionResponse = () => {
    dispatch({ type: 'CLEAR_ACTION_RESPONSE' });
  };

  // Combat methods
  const loadCurrentCombat = useCallback(async () => {
    if (!isAuthenticated) return;
    
    try {
      const result = await gameAPI.getCurrentCombat();
      dispatch({ type: 'SET_CURRENT_COMBAT', payload: result.session });
    } catch (error) {
      console.error('Failed to load current combat:', error);
    }
  }, [isAuthenticated]);

  const startCombat = async (npcId: number): Promise<CombatSession | null> => {
    try {
      const result = await gameAPI.startCombat(npcId);
      dispatch({ type: 'SET_CURRENT_COMBAT', payload: result.combatSession });
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: `Combat started with ${result.npc.name}! Your turn to attack.` });
      return result.combatSession;
    } catch (error: any) {
      const errorMessage = error?.response?.data?.error || 'Failed to start combat';
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: errorMessage });
      console.error('Start combat error:', error);
      return null;
    }
  };

  const executeCombatAction = async (action: CombatAction): Promise<boolean> => {
    if (!state.currentCombat) {
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: 'No active combat session' });
      return false;
    }

    try {
      const result = await gameAPI.executeCombatAction(state.currentCombat.id, action);
      
      // Update combat session
      dispatch({ type: 'UPDATE_COMBAT_SESSION', payload: result.combatSession });
      
      // Generate combat log message for action response
      let logMessage = '';
      if (result.combatLog && result.combatLog.length > 0) {
        logMessage = result.combatLog.map((entry: CombatLogEntry) => {
          if (entry.action === 'attack') {
            return `${entry.actor} attacks ${entry.target} for ${entry.damage} damage${entry.defenseBlocked ? ` (${entry.defenseBlocked} blocked)` : ''}`;
          } else if (entry.action === 'gained_experience') {
            return `${entry.actor} gained ${entry.value} experience!`;
          } else if (entry.action === 'leveled_up') {
            return `🎉 ${entry.actor} leveled up to level ${entry.value}!${entry.healthIncrease ? ` (+${entry.healthIncrease} health)` : ''}`;
          }
          return `${entry.actor} performs ${entry.action}`;
        }).join('\n');
      }
      
      if (result.combatEnded) {
        dispatch({ type: 'SET_CURRENT_COMBAT', payload: null });
        if (result.combatSession.winner === 'player') {
          logMessage += '\n🎉 Victory! You have defeated your opponent!';
        } else if (result.combatSession.winner === 'npc') {
          logMessage += '\n💀 Defeat! You have been defeated...';
        }
        // Reload location to refresh NPC list and player health
        loadLocation();
      }
      
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: logMessage || 'Combat action executed' });
      return true;
    } catch (error: any) {
      const errorMessage = error?.response?.data?.error || 'Failed to execute combat action';
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: errorMessage });
      console.error('Combat action error:', error);
      return false;
    }
  };

  const fleeCombat = async (): Promise<boolean> => {
    if (!state.currentCombat) {
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: 'No active combat session' });
      return false;
    }

    try {
      const result = await gameAPI.fleeCombat(state.currentCombat.id);
      dispatch({ type: 'SET_CURRENT_COMBAT', payload: null });
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: result.message || 'You fled from combat!' });
      return true;
    } catch (error: any) {
      const errorMessage = error?.response?.data?.error || 'Failed to flee from combat';
      dispatch({ type: 'SET_ACTION_RESPONSE', payload: errorMessage });
      console.error('Flee combat error:', error);
      return false;
    }
  };

  useEffect(() => {
    if (isAuthenticated && token) {
      const setupSocketListeners = () => {
        socketService.on('newMessage', (message: GameMessage) => {
          dispatch({ type: 'ADD_MESSAGE', payload: message });
        });

        socketService.on('playerJoined', (data: any) => {
          // Don't show messages about the current player joining
          if (data.username !== user?.username) {
            dispatch({ type: 'PLAYER_JOINED', payload: data });
          }
        });

        socketService.on('playerLeft', (data: any) => {
          // Don't show messages about the current player leaving
          if (data.username !== user?.username) {
            dispatch({ type: 'PLAYER_LEFT', payload: data });
          }
        });

        socketService.on('locationUpdate', (data: any) => {
          dispatch({ type: 'UPDATE_OTHER_PLAYERS', payload: data.otherPlayers });
        });

        socketService.on('locationChanged', (data: any) => {
          loadLocation(data.locationId);
        });

        socketService.on('error', (error: any) => {
          dispatch({ type: 'SET_ERROR', payload: error.message });
        });

        socketService.on('connect', () => {
          dispatch({ type: 'SET_CONNECTION_STATUS', payload: true });
        });

        socketService.on('disconnect', () => {
          dispatch({ type: 'SET_CONNECTION_STATUS', payload: false });
        });

        socketService.on('connect_error', () => {
          dispatch({ type: 'SET_CONNECTION_STATUS', payload: false });
        });
      };

      setupSocketListeners();
      dispatch({ type: 'SET_CONNECTION_STATUS', payload: socketService.isConnected() });
      
      if (socketService.isConnected()) {
        loadLocation();
        loadInventory();
      }
    }
  }, [isAuthenticated, token, loadLocation, loadInventory]);

  return (
    <GameContext.Provider
      value={{
        ...state,
        loadLocation,
        generateLocation,
        generateNPC,
        movePlayer,
        talkToNPC,
        sendChatMessage,
        loadInventory,
        pickupItem,
        generateItem,
        useItem,
        equipItem,
        performQuickAction,
        clearActionResponse,
        currentCombat: state.currentCombat,
        startCombat,
        executeCombatAction,
        fleeCombat,
        loadCurrentCombat,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = (): GameContextType => {
  const context = useContext(GameContext);
  if (context === undefined) {
    throw new Error('useGame must be used within a GameProvider');
  }
  return context;
};