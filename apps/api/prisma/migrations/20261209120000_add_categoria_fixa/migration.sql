ALTER TABLE "financeiro"."categoria_financeira"
  ADD COLUMN IF NOT EXISTS "categoria_fixa" BOOLEAN NOT NULL DEFAULT false;

-- Preserva a classificação usada anteriormente pelo dashboard. Após a migração,
-- a manutenção passa a ser feita apenas pelo campo explícito da categoria.
UPDATE "financeiro"."categoria_financeira"
SET "categoria_fixa" = true
WHERE lower("nome") LIKE '%fix%';
