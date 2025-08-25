-- Create database tables for the dungeon game

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP
);

-- Player characters
CREATE TABLE IF NOT EXISTS players (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  level INTEGER DEFAULT 1,
  experience INTEGER DEFAULT 0,
  health INTEGER DEFAULT 100,
  max_health INTEGER DEFAULT 100,
  current_location_id INTEGER,
  inventory JSONB DEFAULT '[]',
  stats JSONB DEFAULT '{"strength": 10, "dexterity": 10, "intelligence": 10, "constitution": 10}',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_online BOOLEAN DEFAULT FALSE
);

-- Locations in the dungeon
CREATE TABLE IF NOT EXISTS locations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  type VARCHAR(50) DEFAULT 'room',
  coordinates_x INTEGER DEFAULT 0,
  coordinates_y INTEGER DEFAULT 0,
  coordinates_z INTEGER DEFAULT 0,
  connections JSONB DEFAULT '{}',
  environment_data JSONB DEFAULT '{}',
  generated_by_ai BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- NPCs in the game
CREATE TABLE IF NOT EXISTS npcs (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  location_id INTEGER REFERENCES locations(id),
  personality TEXT,
  dialogue_state JSONB DEFAULT '{}',
  stats JSONB DEFAULT '{"health": 50, "level": 1}',
  inventory JSONB DEFAULT '[]',
  ai_context TEXT,
  generated_by_ai BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Items that can be picked up and used
CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  type VARCHAR(50) NOT NULL,
  category VARCHAR(50) NOT NULL,
  rarity VARCHAR(20) DEFAULT 'common',
  properties JSONB DEFAULT '{}',
  stackable BOOLEAN DEFAULT FALSE,
  max_stack INTEGER DEFAULT 1,
  weight INTEGER DEFAULT 1,
  value INTEGER DEFAULT 1,
  requirements JSONB DEFAULT '{}',
  effects JSONB DEFAULT '[]',
  
  -- Container properties
  is_container BOOLEAN DEFAULT FALSE,
  container_capacity INTEGER DEFAULT NULL, -- Max items it can hold
  container_weight_limit INTEGER DEFAULT NULL, -- Max weight it can hold
  container_type VARCHAR(50) DEFAULT NULL, -- 'chest', 'bag', 'backpack', etc.
  
  generated_by_ai BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Objects/Items in the game world (interactive objects, not pickupable)
CREATE TABLE IF NOT EXISTS game_objects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  type VARCHAR(50) NOT NULL,
  location_id INTEGER REFERENCES locations(id),
  owner_player_id INTEGER REFERENCES players(id),
  properties JSONB DEFAULT '{}',
  is_interactive BOOLEAN DEFAULT TRUE,
  generated_by_ai BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Item instances - tracks every individual item in the game world
CREATE TABLE IF NOT EXISTS item_instances (
  id SERIAL PRIMARY KEY,
  item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
  quantity INTEGER DEFAULT 1,
  
  -- Container hierarchy - exactly one of these should be set
  location_id INTEGER REFERENCES locations(id), -- Item is on the ground in a location
  owner_player_id INTEGER REFERENCES players(id), -- Item is in a player's inventory
  owner_npc_id INTEGER REFERENCES npcs(id), -- Item is in an NPC's inventory
  container_object_id INTEGER REFERENCES game_objects(id), -- Item is inside an object container
  container_item_id INTEGER REFERENCES item_instances(id), -- Item is inside another item (nested containers)
  
  -- Additional properties
  equipped BOOLEAN DEFAULT FALSE,
  equipment_slot VARCHAR(20),
  condition_durability INTEGER, -- Current durability (can be different from max)
  custom_properties JSONB DEFAULT '{}', -- Instance-specific modifications
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Ensure item is in exactly one container
  CONSTRAINT item_location_check CHECK (
    (location_id IS NOT NULL)::integer + 
    (owner_player_id IS NOT NULL)::integer + 
    (owner_npc_id IS NOT NULL)::integer +
    (container_object_id IS NOT NULL)::integer +
    (container_item_id IS NOT NULL)::integer = 1
  )
);

-- Game sessions and events
CREATE TABLE IF NOT EXISTS game_events (
  id SERIAL PRIMARY KEY,
  player_id INTEGER REFERENCES players(id),
  event_type VARCHAR(50) NOT NULL,
  event_data JSONB NOT NULL,
  location_id INTEGER REFERENCES locations(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Player interactions and chat
CREATE TABLE IF NOT EXISTS player_interactions (
  id SERIAL PRIMARY KEY,
  from_player_id INTEGER REFERENCES players(id),
  to_player_id INTEGER REFERENCES players(id),
  interaction_type VARCHAR(50) NOT NULL,
  message TEXT,
  location_id INTEGER REFERENCES locations(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI generation history
CREATE TABLE IF NOT EXISTS ai_generations (
  id SERIAL PRIMARY KEY,
  content_type VARCHAR(50) NOT NULL,
  content_id INTEGER NOT NULL,
  prompt_used TEXT NOT NULL,
  model_used VARCHAR(50) DEFAULT 'ollama',
  generation_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  tokens_used INTEGER DEFAULT 0
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_players_user_id ON players(user_id);
CREATE INDEX IF NOT EXISTS idx_players_location ON players(current_location_id);
CREATE INDEX IF NOT EXISTS idx_npcs_location ON npcs(location_id);
CREATE INDEX IF NOT EXISTS idx_objects_location ON game_objects(location_id);
CREATE INDEX IF NOT EXISTS idx_objects_owner ON game_objects(owner_player_id);
CREATE INDEX IF NOT EXISTS idx_events_player ON game_events(player_id);
CREATE INDEX IF NOT EXISTS idx_events_location ON game_events(location_id);
CREATE INDEX IF NOT EXISTS idx_interactions_players ON player_interactions(from_player_id, to_player_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_item ON item_instances(item_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_location ON item_instances(location_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_owner ON item_instances(owner_player_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_npc_owner ON item_instances(owner_npc_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_container ON item_instances(container_object_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_container_item ON item_instances(container_item_id);
CREATE INDEX IF NOT EXISTS idx_items_type ON items(type);
CREATE INDEX IF NOT EXISTS idx_items_rarity ON items(rarity);
CREATE INDEX IF NOT EXISTS idx_items_container ON items(is_container);

-- Create a view for easy container content queries
CREATE OR REPLACE VIEW container_contents AS
SELECT 
  'location' as container_type,
  ii.location_id as container_id,
  l.name as container_name,
  ii.id as item_instance_id,
  i.name as item_name,
  i.type as item_type,
  i.is_container,
  ii.quantity,
  ii.equipped,
  ii.equipment_slot
FROM item_instances ii
JOIN items i ON ii.item_id = i.id
JOIN locations l ON ii.location_id = l.id
WHERE ii.location_id IS NOT NULL

UNION ALL

SELECT 
  'player' as container_type,
  ii.owner_player_id as container_id,
  p.name as container_name,
  ii.id as item_instance_id,
  i.name as item_name,
  i.type as item_type,
  i.is_container,
  ii.quantity,
  ii.equipped,
  ii.equipment_slot
FROM item_instances ii
JOIN items i ON ii.item_id = i.id
JOIN players p ON ii.owner_player_id = p.id
WHERE ii.owner_player_id IS NOT NULL

UNION ALL

SELECT 
  'npc' as container_type,
  ii.owner_npc_id as container_id,
  n.name as container_name,
  ii.id as item_instance_id,
  i.name as item_name,
  i.type as item_type,
  i.is_container,
  ii.quantity,
  ii.equipped,
  ii.equipment_slot
FROM item_instances ii
JOIN items i ON ii.item_id = i.id
JOIN npcs n ON ii.owner_npc_id = n.id
WHERE ii.owner_npc_id IS NOT NULL

UNION ALL

SELECT 
  'object' as container_type,
  ii.container_object_id as container_id,
  go.name as container_name,
  ii.id as item_instance_id,
  i.name as item_name,
  i.type as item_type,
  i.is_container,
  ii.quantity,
  ii.equipped,
  ii.equipment_slot
FROM item_instances ii
JOIN items i ON ii.item_id = i.id
JOIN game_objects go ON ii.container_object_id = go.id
WHERE ii.container_object_id IS NOT NULL

UNION ALL

SELECT 
  'item' as container_type,
  ii.container_item_id as container_id,
  CONCAT(parent_i.name, ' (', parent_ii.id, ')') as container_name,
  ii.id as item_instance_id,
  i.name as item_name,
  i.type as item_type,
  i.is_container,
  ii.quantity,
  ii.equipped,
  ii.equipment_slot
FROM item_instances ii
JOIN items i ON ii.item_id = i.id
JOIN item_instances parent_ii ON ii.container_item_id = parent_ii.id
JOIN items parent_i ON parent_ii.item_id = parent_i.id
WHERE ii.container_item_id IS NOT NULL;

-- Function to get all items in a container recursively
CREATE OR REPLACE FUNCTION get_container_contents_recursive(
  container_type_param TEXT,
  container_id_param INTEGER,
  max_depth INTEGER DEFAULT 10
)
RETURNS TABLE (
  depth INTEGER,
  container_type TEXT,
  container_id INTEGER,
  container_name TEXT,
  item_instance_id INTEGER,
  item_name TEXT,
  item_type TEXT,
  is_container BOOLEAN,
  quantity INTEGER,
  equipped BOOLEAN,
  equipment_slot TEXT
) AS $$
BEGIN
  RETURN QUERY
  WITH RECURSIVE container_tree AS (
    -- Base case: direct contents
    SELECT 
      0 as depth,
      cc.container_type,
      cc.container_id,
      cc.container_name,
      cc.item_instance_id,
      cc.item_name,
      cc.item_type,
      cc.is_container,
      cc.quantity,
      cc.equipped,
      cc.equipment_slot
    FROM container_contents cc
    WHERE cc.container_type = container_type_param 
      AND cc.container_id = container_id_param
    
    UNION ALL
    
    -- Recursive case: contents of container items
    SELECT 
      ct.depth + 1,
      cc.container_type,
      cc.container_id,
      cc.container_name,
      cc.item_instance_id,
      cc.item_name,
      cc.item_type,
      cc.is_container,
      cc.quantity,
      cc.equipped,
      cc.equipment_slot
    FROM container_tree ct
    JOIN container_contents cc ON cc.container_type = 'item' 
      AND cc.container_id = ct.item_instance_id
    WHERE ct.depth < max_depth
      AND ct.is_container = true
  )
  SELECT * FROM container_tree
  ORDER BY depth, item_name;
END;
$$ LANGUAGE plpgsql;

-- Insert a starting location
INSERT INTO locations (name, description, type, coordinates_x, coordinates_y, coordinates_z, connections) 
VALUES (
  'Dungeon Entrance', 
  'A dark, stone entrance to an ancient dungeon. Torches flicker on the walls, casting dancing shadows. The air is thick with mystery and adventure.', 
  'entrance', 
  0, 0, 0, 
  '{}'
) ON CONFLICT DO NOTHING;