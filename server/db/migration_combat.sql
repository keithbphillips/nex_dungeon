-- Combat System Migration
-- Add combat sessions table for turn-based combat

CREATE TABLE IF NOT EXISTS combat_sessions (
  id SERIAL PRIMARY KEY,
  player_id INTEGER REFERENCES players(id) ON DELETE CASCADE,
  npc_id INTEGER REFERENCES npcs(id) ON DELETE CASCADE,
  player_health INTEGER NOT NULL,
  npc_health INTEGER NOT NULL,
  turn_order JSONB DEFAULT '["player", "npc"]',
  current_turn VARCHAR(20) DEFAULT 'player',
  status VARCHAR(20) DEFAULT 'active', -- 'active', 'completed', 'fled'
  winner VARCHAR(20), -- 'player', 'npc', null for ongoing
  combat_log JSONB DEFAULT '[]',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add combat-related indexes
CREATE INDEX IF NOT EXISTS idx_combat_sessions_player ON combat_sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_combat_sessions_npc ON combat_sessions(npc_id);
CREATE INDEX IF NOT EXISTS idx_combat_sessions_status ON combat_sessions(status);

-- Add hostile flag to NPC stats if not exists
-- This will be handled in code by checking if stats.hostile exists

-- Add combat experience tracking
CREATE TABLE IF NOT EXISTS combat_experience (
  id SERIAL PRIMARY KEY,
  player_id INTEGER REFERENCES players(id) ON DELETE CASCADE,
  combat_session_id INTEGER REFERENCES combat_sessions(id) ON DELETE CASCADE,
  experience_gained INTEGER NOT NULL,
  reason VARCHAR(100) NOT NULL, -- 'npc_defeat', 'survival', etc.
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_combat_exp_player ON combat_experience(player_id);
CREATE INDEX IF NOT EXISTS idx_combat_exp_session ON combat_experience(combat_session_id);