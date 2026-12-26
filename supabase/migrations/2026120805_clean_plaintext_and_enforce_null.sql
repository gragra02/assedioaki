-- =============================================================================
-- AssédioAki — Migração 05: Limpar texto puro antigo de dados sensíveis e
-- impedir gravação futura em texto puro nas colunas aggressor_details e witnesses.
-- Execute este arquivo manualmente no SQL Editor do Supabase.
-- =============================================================================

-- 1. Limpar texto puro antigo (dados de teste)
UPDATE public.reports
SET
  aggressor_details = NULL,
  witnesses = NULL
WHERE aggressor_details IS NOT NULL
   OR witnesses IS NOT NULL;

-- 2. Garantir por constraint que aggressor_details e witnesses permaneçam sempre NULL
ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS chk_reports_no_plaintext_sensitive_fields;

ALTER TABLE public.reports
  ADD CONSTRAINT chk_reports_no_plaintext_sensitive_fields
    CHECK (aggressor_details IS NULL AND witnesses IS NULL);

-- =============================================================================
-- Conferência:
--   SELECT count(*) FROM public.reports
--   WHERE aggressor_details IS NOT NULL OR witnesses IS NOT NULL;
--   (Deve retornar 0.)
--
-- Reversão (apenas remove a constraint; os dados antigos já limpos não retornam):
--   ALTER TABLE public.reports
--     DROP CONSTRAINT IF EXISTS chk_reports_no_plaintext_sensitive_fields;
-- =============================================================================
