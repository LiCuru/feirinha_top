-- Migration: add whatsapp_numeros table linked to usuarios
BEGIN;

CREATE TABLE IF NOT EXISTS whatsapp_numeros (
  id SERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  numero VARCHAR(32) NOT NULL,
  is_principal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_usuario_numero UNIQUE (usuario_id, numero)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_numeros_usuario_id ON whatsapp_numeros(usuario_id);

COMMIT;
