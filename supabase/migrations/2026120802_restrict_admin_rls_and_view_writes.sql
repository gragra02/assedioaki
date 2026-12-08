-- =============================================================================
-- AssédioAki — Migração 02: Restringir RLS de admin aos e-mails oficiais
-- e remover permissões de escrita na visão pública reports_public.
-- Execute este arquivo no SQL Editor do Supabase.
-- =============================================================================

-- 1. Garantir que reports_public seja somente leitura
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.reports_public FROM anon, authenticated;

-- 2. Restringir leitura, edição e exclusão direta em reports apenas aos e-mails admin
DROP POLICY IF EXISTS "reports_admin_select" ON public.reports;
CREATE POLICY "reports_admin_select"
  ON public.reports FOR SELECT
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@assedioaki.com.br',
      'contato@assedioaki.com.br'
    )
  );

DROP POLICY IF EXISTS "reports_admin_update" ON public.reports;
CREATE POLICY "reports_admin_update"
  ON public.reports FOR UPDATE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@assedioaki.com.br',
      'contato@assedioaki.com.br'
    )
  )
  WITH CHECK (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@assedioaki.com.br',
      'contato@assedioaki.com.br'
    )
  );

DROP POLICY IF EXISTS "reports_admin_delete" ON public.reports;
CREATE POLICY "reports_admin_delete"
  ON public.reports FOR DELETE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@assedioaki.com.br',
      'contato@assedioaki.com.br'
    )
  );

-- 3. Restringir exclusão de comentários apenas aos e-mails admin
DROP POLICY IF EXISTS "comments_admin_delete" ON public.report_comments;
CREATE POLICY "comments_admin_delete"
  ON public.report_comments FOR DELETE
  TO authenticated
  USING (
    lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'admin@assedioaki.com.br',
      'contato@assedioaki.com.br'
    )
  );
