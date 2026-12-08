-- =============================================================================
-- AssédioAki — Migração de Segurança (RLS, Hash do PIN e Limite de Tentativas)
-- Execute este arquivo no SQL Editor do Supabase (projeto principal).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Garantir coluna pin_hash na tabela reports e migrar access_key em texto puro
ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS pin_hash text;

UPDATE public.reports
SET
  pin_hash = extensions.crypt(access_key, extensions.gen_salt('bf', 10)),
  access_key = NULL
WHERE access_key IS NOT NULL
  AND btrim(access_key) <> ''
  AND (pin_hash IS NULL OR btrim(pin_hash) = '');

UPDATE public.reports
SET access_key = NULL
WHERE access_key IS NOT NULL;

-- 2. Trigger BEFORE INSERT para nunca armazenar o PIN em texto puro no banco
CREATE OR REPLACE FUNCTION public.hash_report_access_key()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.access_key IS NOT NULL AND btrim(NEW.access_key) <> '' THEN
    NEW.pin_hash := extensions.crypt(btrim(NEW.access_key), extensions.gen_salt('bf', 10));
    NEW.access_key := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hash_report_access_key ON public.reports;
CREATE TRIGGER trg_hash_report_access_key
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.hash_report_access_key();

-- 3. Tabela de controle de tentativas de PIN (bloqueio após 5 erros por 15 min)
CREATE TABLE IF NOT EXISTS public.pin_attempt_limits (
  protocol_id text PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pin_attempt_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pin_attempt_limits FROM anon, authenticated;

-- 4. Função interna de verificação do PIN com bloqueio por força bruta
CREATE OR REPLACE FUNCTION public.verify_report_pin_with_rate_limit(
  p_id text,
  p_pin text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_limit public.pin_attempt_limits%ROWTYPE;
  v_pin_hash text;
  v_access_key text;
  v_valid boolean := false;
BEGIN
  SELECT * INTO v_limit
  FROM public.pin_attempt_limits
  WHERE protocol_id = p_id;

  IF FOUND AND v_limit.locked_until IS NOT NULL AND v_limit.locked_until > now() THEN
    RAISE EXCEPTION 'TOO_MANY_ATTEMPTS: Muitas tentativas incorretas. Aguarde 15 minutos antes de tentar novamente.';
  END IF;

  SELECT pin_hash, access_key
  INTO v_pin_hash, v_access_key
  FROM public.reports
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_pin_hash IS NOT NULL AND btrim(v_pin_hash) <> '' THEN
    v_valid := (v_pin_hash = extensions.crypt(btrim(p_pin), v_pin_hash));
  ELSIF v_access_key IS NOT NULL AND btrim(v_access_key) <> '' THEN
    v_valid := (v_access_key = btrim(p_pin));
    IF v_valid THEN
      UPDATE public.reports
      SET
        pin_hash = extensions.crypt(btrim(p_pin), extensions.gen_salt('bf', 10)),
        access_key = NULL
      WHERE id = p_id;
    END IF;
  END IF;

  IF v_valid THEN
    DELETE FROM public.pin_attempt_limits WHERE protocol_id = p_id;
    RETURN true;
  END IF;

  INSERT INTO public.pin_attempt_limits (protocol_id, failed_attempts, locked_until, updated_at)
  VALUES (
    p_id,
    1,
    NULL,
    now()
  )
  ON CONFLICT (protocol_id) DO UPDATE
  SET
    failed_attempts = CASE
      WHEN public.pin_attempt_limits.locked_until IS NOT NULL
           AND public.pin_attempt_limits.locked_until <= now() THEN 1
      ELSE public.pin_attempt_limits.failed_attempts + 1
    END,
    locked_until = CASE
      WHEN (
        CASE
          WHEN public.pin_attempt_limits.locked_until IS NOT NULL
               AND public.pin_attempt_limits.locked_until <= now() THEN 1
          ELSE public.pin_attempt_limits.failed_attempts + 1
        END
      ) >= 5 THEN now() + interval '15 minutes'
      ELSE NULL
    END,
    updated_at = now();

  RETURN false;
END;
$$;

-- 5. RPCs protegidas por verify_report_pin_with_rate_limit
CREATE OR REPLACE FUNCTION public.get_report_by_protocol_and_pin(
  p_id text,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row jsonb;
BEGIN
  IF NOT public.verify_report_pin_with_rate_limit(p_id, p_pin) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'id', r.id,
    'title', r.title,
    'description', r.description,
    'category', r.category,
    'location_type', r.location_type,
    'address', r.address,
    'city', r.city,
    'state', r.state,
    'lat', r.lat,
    'lng', r.lng,
    'date_time', r.date_time,
    'period_of_day', r.period_of_day,
    'risk_level', r.risk_level,
    'status', r.status,
    'forward_destination', r.forward_destination,
    'encrypted_payload', r.encrypted_payload,
    'encryption_hash', r.encryption_hash,
    'timeline', r.timeline,
    'attachments', r.attachments,
    'created_at', r.created_at,
    'updated_at', r.updated_at
  )
  INTO v_row
  FROM public.reports r
  WHERE r.id = p_id;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_report_with_pin(
  p_id text,
  p_pin text,
  p_data jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.verify_report_pin_with_rate_limit(p_id, p_pin) THEN
    RETURN false;
  END IF;

  UPDATE public.reports
  SET
    title = COALESCE(p_data->>'title', title),
    category = COALESCE(p_data->>'category', category),
    location_type = COALESCE(p_data->>'location_type', location_type),
    address = COALESCE(p_data->>'address', address),
    city = COALESCE(p_data->>'city', city),
    state = COALESCE(p_data->>'state', state),
    lat = CASE WHEN p_data ? 'lat' THEN (p_data->>'lat')::double precision ELSE lat END,
    lng = CASE WHEN p_data ? 'lng' THEN (p_data->>'lng')::double precision ELSE lng END,
    date_time = COALESCE(p_data->>'date_time', date_time),
    period_of_day = COALESCE(p_data->>'period_of_day', period_of_day),
    description = COALESCE(p_data->>'description', description),
    aggressor_details = NULL,
    witnesses = NULL,
    risk_level = COALESCE(p_data->>'risk_level', risk_level),
    encrypted_payload = COALESCE(p_data->>'encrypted_payload', encrypted_payload),
    encryption_hash = COALESCE(p_data->>'encryption_hash', encryption_hash),
    timeline = COALESCE(p_data->'timeline', timeline),
    updated_at = now()
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_timeline_with_pin(
  p_id text,
  p_pin text,
  p_timeline jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.verify_report_pin_with_rate_limit(p_id, p_pin) THEN
    RETURN false;
  END IF;

  UPDATE public.reports
  SET
    timeline = COALESCE(p_timeline, '[]'::jsonb),
    updated_at = now()
  WHERE id = p_id;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_report_with_pin(
  p_id text,
  p_pin text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.verify_report_pin_with_rate_limit(p_id, p_pin) THEN
    RETURN false;
  END IF;

  DELETE FROM public.reports WHERE id = p_id;
  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_report_by_protocol_and_pin(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_report_with_pin(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_timeline_with_pin(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_report_with_pin(text, text) TO anon, authenticated;

-- 6. Visão pública restrita (apenas colunas públicas, sem PIN, hash ou payload)
CREATE OR REPLACE VIEW public.reports_public AS
SELECT
  id,
  title,
  description,
  category,
  location_type,
  address,
  city,
  state,
  lat,
  lng,
  date_time,
  period_of_day,
  risk_level,
  status,
  created_at
FROM public.reports;

GRANT SELECT ON public.reports_public TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.reports_public FROM anon, authenticated;

-- 7. Políticas RLS para reports e report_comments
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_comments ENABLE ROW LEVEL SECURITY;

-- reports: anon só pode inserir; apenas e-mails admin oficiais podem ler/editar/apagar direto
DROP POLICY IF EXISTS "reports_anon_insert" ON public.reports;
CREATE POLICY "reports_anon_insert"
  ON public.reports FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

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

-- report_comments: anon pode ler e inserir; apenas e-mails admin oficiais podem apagar
DROP POLICY IF EXISTS "comments_public_select" ON public.report_comments;
CREATE POLICY "comments_public_select"
  ON public.report_comments FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "comments_public_insert" ON public.report_comments;
CREATE POLICY "comments_public_insert"
  ON public.report_comments FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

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
