import axios from 'axios';
import { Player } from '../types';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  register: async (username: string, email: string, password: string) => {
    const response = await api.post('/auth/register', { username, email, password });
    return response.data;
  },

  login: async (username: string, password: string) => {
    const response = await api.post('/auth/login', { username, password });
    return response.data;
  },

  logout: async () => {
    const response = await api.post('/auth/logout');
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },
};

export const gameAPI = {
  getPlayer: async (): Promise<Player> => {
    const response = await api.get('/game/player');
    return response.data;
  },

  getLocation: async (locationId?: number) => {
    const url = locationId ? `/game/location/${locationId}` : '/game/location';
    const response = await api.get(url);
    return response.data;
  },

  generateLocation: async (theme: string = 'dungeon', connectedTo?: number) => {
    const response = await api.post('/game/generate/location', { theme, connectedTo });
    return response.data;
  },

  generateNPC: async (locationId: number) => {
    const response = await api.post('/game/generate/npc', { locationId });
    return response.data;
  },

  movePlayer: async (direction: string) => {
    const response = await api.post('/game/move', { direction });
    return response.data;
  },

  talkToNPC: async (npcId: number, message: string) => {
    const response = await api.post('/game/npc/talk', { npcId, message });
    return response.data;
  },

  performAction: async (action: string) => {
    const response = await api.post('/game/action', { action });
    return response.data;
  },

  getOllamaStatus: async () => {
    const response = await api.get('/game/ollama/status');
    return response.data;
  },

  // Inventory management
  getInventory: async () => {
    const response = await api.get('/game/inventory');
    return response.data;
  },

  generateItem: async (itemType: string = 'random', addToInventory: boolean = false) => {
    const response = await api.post('/game/generate/item', { itemType, addToInventory });
    return response.data;
  },

  pickupItem: async (objectId: number) => {
    const response = await api.post('/game/item/pickup', { objectId });
    return response.data;
  },

  equipItem: async (itemId: number, slot: string) => {
    const response = await api.post('/game/item/equip', { itemId, slot });
    return response.data;
  },

  useItem: async (itemId: number) => {
    const response = await api.post('/game/item/use', { itemId });
    return response.data;
  },

  // Container system
  moveItem: async (itemInstanceId: number, containerType: string, containerId: number) => {
    const response = await api.post('/game/container/move-item', {
      itemInstanceId,
      containerType,
      containerId
    });
    return response.data;
  },

  getContainerContents: async (containerType: string, containerId: number, depth: number = 10) => {
    const response = await api.get(`/game/container/${containerType}/${containerId}/contents?depth=${depth}`);
    return response.data;
  },

  createContainer: async (containerData: {
    name: string;
    description: string;
    containerType: string;
    capacity: number;
    weightLimit: number;
    category: string;
  }) => {
    const response = await api.post('/game/container/create', containerData);
    return response.data;
  },

  generateContainer: async (containerType: string = 'chest', theme: string = 'dungeon') => {
    const response = await api.post('/game/container/generate', {
      containerType,
      theme
    });
    return response.data;
  },

  // Combat System
  startCombat: async (npcId: number) => {
    const response = await api.post('/game/combat/start', { npcId });
    return response.data;
  },

  executeCombatAction: async (combatSessionId: number, action: any) => {
    const response = await api.post('/game/combat/action', { combatSessionId, action });
    return response.data;
  },

  getCurrentCombat: async () => {
    const response = await api.get('/game/combat/current');
    return response.data;
  },

  fleeCombat: async (combatSessionId: number) => {
    const response = await api.post('/game/combat/flee', { combatSessionId });
    return response.data;
  },

  // Character Classes
  getCharacterClasses: async () => {
    const response = await api.get('/game/classes');
    return response.data;
  },

  getCharacterClassInfo: async (className: string) => {
    const response = await api.get(`/game/classes/${className}`);
    return response.data;
  },

  setPlayerClass: async (className: string) => {
    const response = await api.post('/game/player/class', { className });
    return response.data;
  },

  getPlayerAbilities: async () => {
    const response = await api.get('/game/player/abilities');
    return response.data;
  },
};

export default api;