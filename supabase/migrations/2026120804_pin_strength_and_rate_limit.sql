-- =============================================================================
-- AssédioAki — Migração 04: Validação de PIN forte no banco + Limite de
-- tentativas seguro contra concorrência (sem RAISE EXCEPTION / rollback).
-- Não apaga dados existentes e mantém compatibilidade com PINs já cadastrados.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Função interna para validar força de PINs novos (não afeta PINs antigos já salvos)
CREATE OR REPLACE FUNCTION public.validate_new_report_pin(p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pin text := btrim(coalesce(p_pin, ''));
  v_len integer;
  v_i integer;
  v_prev integer;
  v_curr integer;
  v_asc boolean := true;
  v_desc boolean := true;
BEGIN
  -- Mínimo de 6 dígitos numéricos
  IF v_pin !~ '^\d{6,}$' THEN
    RETURN false;
  END IF;

  -- Recusar dígitos todos iguais (ex.: 111111, 000000)
  IF v_pin ~ '^(\d)\1+$' THEN
    RETURN false;
  END IF;

  -- Recusar sequências crescentes ou decrescentes (ex.: 123456, 654321)
  v_len := char_length(v_pin);
  FOR v_i IN 2..v_len LOOP
    v_prev := substring(v_pin FROM v_i - 1 FOR 1)::integer;
    v_curr := substring(v_pin FROM v_i FOR 1)::integer;
    IF v_curr - v_prev <> 1 THEN
      v_asc := false;
    END IF;
    IF v_curr - v_prev <> -1 THEN
      v_desc := false;
    END IF;
  END LOOP;

  IF v_asc OR v_desc THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_new_report_pin(text) FROM PUBLIC, anon, authenticated;

-- 2. Trigger BEFORE INSERT: valida força do PIN novo e salva apenas hash bcrypt
CREATE OR REPLACE FUNCTION public.hash_report_access_key()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pin text := btrim(coalesce(NEW.access_key, ''));
BEGIN
  IF v_pin = '' THEN
    IF NEW.pin_hash IS NULL OR btrim(NEW.pin_hash) = '' THEN
      RAISE EXCEPTION 'PIN_INVALID: Escolha um PIN válido de pelo menos 6 números.';
    END IF;
    NEW.access_key := NULL;
    RETURN NEW;
  END IF;

  IF NOT public.validate_new_report_pin(v_pin) THEN
    RAISE EXCEPTION 'PIN_WEAK: O PIN deve ter pelo menos 6 números, sem repetições ou sequências.';
  END IF;

  NEW.pin_hash := extensions.crypt(v_pin, extensions.gen_salt('bf'));
  NEW.access_key := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hash_report_access_key ON public.reports;
CREATE TRIGGER trg_hash_report_access_key
  BEFORE INSERT ON public.reports
  FOR EACH ROW
  EXECUTE FUNCTION public.hash_report_access_key();

-- 3. Garantir RLS na tabela de tentativas sem acesso direto para anon/authenticated
CREATE TABLE IF NOT EXISTS public.pin_attempt_limits (
  protocol_id text PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pin_attempt_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pin_attempt_limits FROM PUBLIC, anon, authenticated;

-- 4. Função auxiliar única de verificação + limite de tentativas
-- Retorna status ('ok' | 'invalid' | 'locked') sem RAISE EXCEPTION para não desfazer a contagem.
DROP FUNCTION IF EXISTS public.verify_report_pin_with_rate_limit(text, text);
CREATE FUNCTION public.verify_report_pin_with_rate_limit(
  p_id text,
  p_pin text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_protocol text := btrim(coalesce(p_id, ''));
  v_pin text := btrim(coalesce(p_pin, ''));
  v_limit public.pin_attempt_limits%ROWTYPE;
  v_pin_hash text;
  v_access_key text;
  v_valid boolean := false;
  v_attempts integer;
BEGIN
  IF v_protocol = '' OR v_pin = '' THEN
    RETURN 'invalid';
  END IF;

  -- Lock transacional por protocolo contra tentativas simultâneas
  PERFORM pg_advisory_xact_lock(hashtext('pin_limit:' || v_protocol));

  SELECT * INTO v_limit
  FROM public.pin_attempt_limits
  WHERE protocol_id = v_protocol;

  IF FOUND AND v_limit.locked_until IS NOT NULL AND v_limit.locked_until > now() THEN
    RETURN 'locked';
  END IF;

  SELECT pin_hash, access_key
  INTO v_pin_hash, v_access_key
  FROM public.reports
  WHERE id = v_protocol;

  IF FOUND THEN
    IF v_pin_hash IS NOT NULL AND btrim(v_pin_hash) <> '' THEN
      v_valid := (v_pin_hash = extensions.crypt(v_pin, v_pin_hash));
    ELSIF v_access_key IS NOT NULL AND btrim(v_access_key) <> '' THEN
      v_valid := (v_access_key = v_pin);
      IF v_valid THEN
        UPDATE public.reports
        SET
          pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf')),
          access_key = NULL
        WHERE id = v_protocol;
      END IF;
    END IF;
  END IF;

  IF v_valid THEN
    DELETE FROM public.pin_attempt_limits WHERE protocol_id = v_protocol;
    RETURN 'ok';
  END IF;

  -- Conta falha tanto para PIN errado quanto para protocolo inexistente (mesma resposta)
  INSERT INTO public.pin_attempt_limits (protocol_id, failed_attempts, locked_until, updated_at)
  VALUES (v_protocol, 1, NULL, now())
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
    updated_at = now()
  RETURNING failed_attempts INTO v_attempts;

  IF v_attempts >= 5 THEN
    RETURN 'locked';
  END IF;

  RETURN 'invalid';
END;
$$;

REVOKE ALL ON FUNCTION public.verify_report_pin_with_rate_limit(text, text) FROM PUBLIC, anon, authenticated;

-- 5. Todas as RPCs que recebem PIN passam a retornar status estruturado sem RAISE EXCEPTION
DROP FUNCTION IF EXISTS public.get_report_by_protocol_and_pin(text, text);
CREATE FUNCTION public.get_report_by_protocol_and_pin(
  p_id text,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_row jsonb;
BEGIN
  v_status := public.verify_report_pin_with_rate_limit(p_id, p_pin);
  IF v_status <> 'ok' THEN
    RETURN jsonb_build_object('status', v_status);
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
  WHERE r.id = btrim(p_id);

  IF v_row IS NULL THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'report', v_row);
END;
$$;

DROP FUNCTION IF EXISTS public.update_report_with_pin(text, text, jsonb);
CREATE FUNCTION public.update_report_with_pin(
  p_id text,
  p_pin text,
  p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  v_status := public.verify_report_pin_with_rate_limit(p_id, p_pin);
  IF v_status <> 'ok' THEN
    RETURN jsonb_build_object('status', v_status);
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
  WHERE id = btrim(p_id);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  RETURN jsonb_build_object('status', 'ok');
END;
$$;

DROP FUNCTION IF EXISTS public.update_timeline_with_pin(text, text, jsonb);
CREATE FUNCTION public.update_timeline_with_pin(
  p_id text,
  p_pin text,
  p_timeline jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  v_status := public.verify_report_pin_with_rate_limit(p_id, p_pin);
  IF v_status <> 'ok' THEN
    RETURN jsonb_build_object('status', v_status);
  END IF;

  UPDATE public.reports
  SET
    timeline = COALESCE(p_timeline, '[]'::jsonb),
    updated_at = now()
  WHERE id = btrim(p_id);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  RETURN jsonb_build_object('status', 'ok');
END;
$$;

DROP FUNCTION IF EXISTS public.delete_report_with_pin(text, text);
CREATE FUNCTION public.delete_report_with_pin(
  p_id text,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  v_status := public.verify_report_pin_with_rate_limit(p_id, p_pin);
  IF v_status <> 'ok' THEN
    RETURN jsonb_build_object('status', v_status);
  END IF;

  DELETE FROM public.reports WHERE id = btrim(p_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  RETURN jsonb_build_object('status', 'ok');
END;
$$;

REVOKE ALL ON FUNCTION public.get_report_by_protocol_and_pin(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_report_with_pin(text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_timeline_with_pin(text, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_report_with_pin(text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_report_by_protocol_and_pin(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_report_with_pin(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_timeline_with_pin(text, text, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_report_with_pin(text, text) TO anon, authenticated;
