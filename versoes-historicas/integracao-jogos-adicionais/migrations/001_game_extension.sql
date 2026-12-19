-- Migration ADITIVA. Aplicar uma vez na base D1 EXISTENTE.
-- Não altera as tabelas de Quiz, Stop, salas, usuários ou histórico atual.
CREATE TABLE IF NOT EXISTS family_game_extensions (
  room_code TEXT PRIMARY KEY,
  game_type TEXT NOT NULL CHECK(game_type IN ('mimica','impostor','telefone')),
  state_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_game_extensions_updated ON family_game_extensions(updated_at);
