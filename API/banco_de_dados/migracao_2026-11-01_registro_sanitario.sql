-- D80 (2026-11-01): produto de ORIGEM ANIMAL exige o registro da inspeção
-- sanitária (SIM/SIE/SIF ou selo ARTE), declarado pela vendedora no anúncio.
-- Anúncios existentes nascem como "não é de origem animal" — quem vende
-- marca ao editar; a moderação confere pela denúncia.
BEGIN;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS origem_animal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE produto_venda ADD COLUMN IF NOT EXISTS registro_sanitario VARCHAR(80);
ALTER TABLE produto_venda ADD CONSTRAINT chk_produto_venda_registro_sanitario CHECK (NOT origem_animal OR registro_sanitario IS NOT NULL);
COMMENT ON COLUMN produto_venda.origem_animal IS 'D80: produto de origem animal (queijo, leite, carne, ovos, mel, embutidos) — exige registro_sanitario.';
COMMENT ON COLUMN produto_venda.registro_sanitario IS 'D80: registro da inspeção sanitária declarado pela vendedora (SIM/SIE/SIF/ARTE + número). A plataforma não inspeciona; mostra no anúncio.';
COMMIT;
