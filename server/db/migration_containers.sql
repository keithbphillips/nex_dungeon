-- Migration to add container system support

-- Add container properties to items table
ALTER TABLE items 
ADD COLUMN IF NOT EXISTS is_container BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS container_capacity INTEGER DEFAULT NULL,
ADD COLUMN IF NOT EXISTS container_weight_limit INTEGER DEFAULT NULL,
ADD COLUMN IF NOT EXISTS container_type VARCHAR(50) DEFAULT NULL;

-- Add new container reference columns to item_instances
ALTER TABLE item_instances 
ADD COLUMN IF NOT EXISTS owner_npc_id INTEGER REFERENCES npcs(id),
ADD COLUMN IF NOT EXISTS container_item_id INTEGER REFERENCES item_instances(id);

-- Update the constraint to include new container types
ALTER TABLE item_instances DROP CONSTRAINT IF EXISTS item_location_check;
ALTER TABLE item_instances ADD CONSTRAINT item_location_check CHECK (
  (location_id IS NOT NULL)::integer + 
  (owner_player_id IS NOT NULL)::integer + 
  (owner_npc_id IS NOT NULL)::integer +
  (container_object_id IS NOT NULL)::integer +
  (container_item_id IS NOT NULL)::integer = 1
);

-- Add new indexes
CREATE INDEX IF NOT EXISTS idx_item_instances_npc_owner ON item_instances(owner_npc_id);
CREATE INDEX IF NOT EXISTS idx_item_instances_container_item ON item_instances(container_item_id);
CREATE INDEX IF NOT EXISTS idx_items_container ON items(is_container);