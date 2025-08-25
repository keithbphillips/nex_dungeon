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