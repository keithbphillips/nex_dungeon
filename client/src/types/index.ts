export interface User {
  id: number;
  username: string;
  email: string;
}

export interface PlayerLevelInfo {
  level: number;
  totalExperience: number;
  experienceInCurrentLevel: number;
  experienceNeededForNextLevel: number;
  experienceToNextLevel: number;
  maxHealth: number;
  progressPercent: number;
}

export interface Player {
  id: number;
  user_id: number;
  name: string;
  level: number;
  experience: number;
  health: number;
  max_health: number;
  current_location_id: number;
  inventory: InventoryItem[];
  stats: PlayerStats;
  is_online: boolean;
  character_class?: string;
  levelInfo?: PlayerLevelInfo;
}

export interface Location {
  id: number;
  name: string;
  description: string;
  type: string;
  coordinates_x: number;
  coordinates_y: number;
  coordinates_z: number;
  connections: { [direction: string]: number };
  environment_data: any;
  generated_by_ai: boolean;
}

export interface NPC {
  id: number;
  name: string;
  description: string;
  location_id: number;
  personality: string;
  dialogue_state: any;
  stats: {
    health: number;
    level: number;
    hostile?: boolean;
  };
  inventory: any[];
}

export interface Item {
  id: number;
  name: string;
  description: string;
  type: ItemType;
  category: ItemCategory;
  rarity: ItemRarity;
  properties: ItemProperties;
  stackable: boolean;
  max_stack: number;
  weight: number;
  value: number;
  requirements?: {
    level?: number;
    stats?: Partial<PlayerStats>;
  };
  effects?: ItemEffect[];
  generated_by_ai: boolean;
  created_at: string;
  
  // Container properties
  is_container?: boolean;
  container_capacity?: number;
  container_weight_limit?: number;
  container_type?: string;
}

export interface InventoryItem extends Item {
  instance_id?: number;
  quantity: number;
  equipped?: boolean;
  slot?: EquipmentSlot;
  condition_durability?: number;
}

export enum ItemType {
  WEAPON = 'weapon',
  ARMOR = 'armor',
  CONSUMABLE = 'consumable',
  QUEST = 'quest',
  MATERIAL = 'material',
  TOOL = 'tool',
  CONTAINER = 'container',
  MISC = 'misc'
}

export enum ItemCategory {
  // Weapons
  SWORD = 'sword',
  AXE = 'axe',
  BOW = 'bow',
  STAFF = 'staff',
  DAGGER = 'dagger',
  
  // Armor
  HELMET = 'helmet',
  CHEST = 'chest',
  LEGS = 'legs',
  BOOTS = 'boots',
  GLOVES = 'gloves',
  SHIELD = 'shield',
  
  // Consumables
  POTION = 'potion',
  FOOD = 'food',
  SCROLL = 'scroll',
  
  // Containers
  STORAGE_CHEST = 'chest',
  BAG = 'bag',
  BACKPACK = 'backpack',
  BOX = 'box',
  BARREL = 'barrel',
  SATCHEL = 'satchel',
  
  // Other
  MATERIAL = 'material',
  QUEST_ITEM = 'quest_item',
  TOOL = 'tool',
  MISC = 'misc'
}

export enum ItemRarity {
  COMMON = 'common',
  UNCOMMON = 'uncommon',
  RARE = 'rare',
  EPIC = 'epic',
  LEGENDARY = 'legendary'
}

export enum EquipmentSlot {
  MAIN_HAND = 'main_hand',
  OFF_HAND = 'off_hand',
  HEAD = 'head',
  CHEST = 'chest',
  LEGS = 'legs',
  FEET = 'feet',
  HANDS = 'hands',
  NECK = 'neck',
  RING_1 = 'ring_1',
  RING_2 = 'ring_2'
}

export interface ItemProperties {
  damage?: number;
  defense?: number;
  durability?: number;
  max_durability?: number;
  stat_bonuses?: Partial<PlayerStats>;
  [key: string]: any;
}

export interface ItemEffect {
  type: 'heal' | 'damage' | 'buff' | 'debuff';
  value: number;
  duration?: number;
  stat?: keyof PlayerStats;
}

export interface PlayerStats {
  strength: number;
  dexterity: number;
  intelligence: number;
  constitution: number;
}

export interface GameObject {
  id: number;
  name: string;
  description: string;
  type: string;
  location_id: number;
  owner_player_id?: number;
  properties: any;
  is_interactive: boolean;
  generated_by_ai: boolean;
}

export interface GameMessage {
  id: number;
  username: string;
  playerId: number;
  message: string;
  type: 'chat' | 'action' | 'system';
  timestamp: string;
  locationId: number;
}

export interface AuthState {
  user: User | null;
  player: Player | null;
  token: string | null;
  isAuthenticated: boolean;
}

export interface GameState {
  currentLocation: Location | null;
  npcs: NPC[];
  objects: GameObject[];
  otherPlayers: Player[];
  messages: GameMessage[];
  isConnected: boolean;
}

// Container System Types

export type ContainerType = 'location' | 'player' | 'npc' | 'object' | 'item';

export interface ContainerContent {
  depth: number;
  container_type: ContainerType;
  container_id: number;
  container_name: string;
  item_instance_id: number;
  item_name: string;
  item_type: ItemType;
  is_container: boolean;
  quantity: number;
  equipped: boolean;
  equipment_slot: string | null;
}

export interface ContainerInfo {
  type: ContainerType;
  id: number;
  name: string;
  capacity?: number;
  weight_limit?: number;
  current_items?: number;
  current_weight?: number;
}

export interface ItemInstance {
  id: number;
  item_id: number;
  quantity: number;
  location_id?: number;
  owner_player_id?: number;
  owner_npc_id?: number;
  container_object_id?: number;
  container_item_id?: number;
  equipped: boolean;
  equipment_slot?: string;
  condition_durability?: number;
  custom_properties: any;
}

export interface MoveItemRequest {
  itemInstanceId: number;
  containerType: ContainerType;
  containerId: number;
}

export interface CreateContainerRequest {
  name: string;
  description: string;
  containerType: string;
  capacity: number;
  weightLimit: number;
  category: string;
}

export interface GenerateContainerRequest {
  containerType?: string;
  theme?: string;
}

// Combat System Types

export interface CombatSession {
  id: number;
  player_id: number;
  npc_id: number;
  player_health: number;
  npc_health: number;
  turn_order: string[];
  current_turn: 'player' | 'npc';
  status: 'active' | 'completed' | 'fled';
  winner?: 'player' | 'npc' | null;
  combat_log: CombatLogEntry[];
  created_at: string;
  updated_at: string;
}

export interface CombatLogEntry {
  actor: string;
  action: 'attack' | 'defend' | 'use_item' | 'gained_experience' | 'leveled_up';
  target?: string;
  damage?: number;
  defenseBlocked?: number;
  result?: 'killed' | 'damaged' | 'healed' | 'missed';
  value?: number; // For experience gained, item effects, etc.
  healthIncrease?: number; // For level up health increase
}

export interface CombatAction {
  type: 'attack' | 'defend' | 'use_item' | 'flee';
  itemId?: number; // For use_item actions
}

export interface CombatResult {
  success: boolean;
  combatSession: CombatSession;
  combatLog: CombatLogEntry[];
  combatEnded: boolean;
}

export interface CombatParticipant {
  id: number;
  name: string;
  health: number;
  maxHealth?: number;
  level?: number;
  stats?: PlayerStats | NPCStats;
}

export interface NPCStats {
  health: number;
  level: number;
  hostile?: boolean;
}