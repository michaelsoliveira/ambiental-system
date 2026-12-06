-- Ata 03/2026: juros e multa após o vencimento nos boletos (Asaas)
ALTER TABLE "financeiro"."lancamentos" ADD COLUMN IF NOT EXISTS "multa_percentual" DECIMAL(5,2);
ALTER TABLE "financeiro"."lancamentos" ADD COLUMN IF NOT EXISTS "juros_mensal_percentual" DECIMAL(5,2);
ALTER TABLE "financeiro"."configuracao_financeira" ADD COLUMN IF NOT EXISTS "multa_padrao_percentual" DECIMAL(5,2);
ALTER TABLE "financeiro"."configuracao_financeira" ADD COLUMN IF NOT EXISTS "juros_padrao_mensal_percentual" DECIMAL(5,2);
