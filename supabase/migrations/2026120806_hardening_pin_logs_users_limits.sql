-- =============================================================================
-- AssédioAki — Migração 06: Hardening de PIN por IP, limites de tamanho,
-- access_logs e proteção da tabela users.
-- Execute este arquivo manualmente no SQL Editor do Supabase.
-- =============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- 1. Helper para hash do IP vindo de cf-connecting-ip (usa submission_salt)
-- -----------------------------------------------------------------------------
create or replace function public.get_request_client_ip_hash()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text;
  v_hash text;
begin
  if v_headers is null then
    return 'sql-editor';
  end if;

  v_ip := coalesce(
    nullif(btrim(v_headers ->> 'cf-connecting-ip'), ''),
    nullif(btrim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''),
    'desconhecido'
  );

  select encode(extensions.digest(s.salt || v_ip, 'sha256'), 'hex')
    into v_hash
    from public.submission_salt s;

  return coalesce(v_hash, encode(extensions.digest(v_ip, 'sha256'), 'hex'));
end;
$$;

revoke all on function public.get_request_client_ip_hash() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Limite de tentativas do PIN por (protocol_id, IP) + teto global por protocolo
--    - 5 erros do mesmo IP no mesmo protocolo: bloqueia apenas esse IP por 15 min
--    - 20 erros no mesmo protocolo em 15 min (IPs somados): bloqueia por 15 min
--    - Acerto do PIN zera somente o contador daquele IP
-- -----------------------------------------------------------------------------
drop table if exists public.pin_attempt_limits;
create table public.pin_attempt_limits (
  protocol_id text not null,
  client_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (protocol_id, client_hash)
);

create index if not exists pin_attempt_limits_protocol_idx
  on public.pin_attempt_limits (protocol_id, updated_at);

alter table public.pin_attempt_limits enable row level security;
revoke all on public.pin_attempt_limits from anon, authenticated;

create or replace function public.verify_report_pin_with_rate_limit(
  p_id text,
  p_pin text
)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_protocol_id text := btrim(coalesce(p_id, ''));
  v_pin text := btrim(coalesce(p_pin, ''));
  v_hash text := public.get_request_client_ip_hash();
  v_limit public.pin_attempt_limits%rowtype;
  v_protocol_failures integer := 0;
  v_pin_hash text;
  v_access_key text;
  v_valid boolean := false;
  v_attempts integer := 0;
begin
  if v_protocol_id = '' or v_pin = '' then
    return 'invalid';
  end if;

  perform pg_advisory_xact_lock(hashtext('pin:' || v_protocol_id));

  delete from public.pin_attempt_limits
  where updated_at < now() - interval '24 hours';

  select * into v_limit
  from public.pin_attempt_limits
  where protocol_id = v_protocol_id
    and client_hash = v_hash;

  if found and v_limit.locked_until is not null and v_limit.locked_until > now() then
    return 'locked';
  end if;

  select coalesce(sum(failed_attempts), 0)
    into v_protocol_failures
    from public.pin_attempt_limits
   where protocol_id = v_protocol_id
     and updated_at > now() - interval '15 minutes';

  if v_protocol_failures >= 20 then
    return 'locked';
  end if;

  select pin_hash, access_key
    into v_pin_hash, v_access_key
    from public.reports
   where id = v_protocol_id;

  if found then
    if v_pin_hash is not null and btrim(v_pin_hash) <> '' then
      v_valid := (v_pin_hash = extensions.crypt(v_pin, v_pin_hash));
    elsif v_access_key is not null and btrim(v_access_key) <> '' then
      v_valid := (v_access_key = v_pin);
      if v_valid then
        update public.reports
        set
          pin_hash = extensions.crypt(v_pin, extensions.gen_salt('bf', 10)),
          access_key = null
        where id = v_protocol_id;
      end if;
    end if;
  end if;

  if v_valid then
    delete from public.pin_attempt_limits
    where protocol_id = v_protocol_id
      and client_hash = v_hash;
    return 'ok';
  end if;

  insert into public.pin_attempt_limits (
    protocol_id,
    client_hash,
    failed_attempts,
    locked_until,
    updated_at
  )
  values (v_protocol_id, v_hash, 1, null, now())
  on conflict (protocol_id, client_hash) do update
  set
    failed_attempts = case
      when public.pin_attempt_limits.locked_until is not null
           and public.pin_attempt_limits.locked_until <= now() then 1
      else public.pin_attempt_limits.failed_attempts + 1
    end,
    locked_until = case
      when (
        case
          when public.pin_attempt_limits.locked_until is not null
               and public.pin_attempt_limits.locked_until <= now() then 1
          else public.pin_attempt_limits.failed_attempts + 1
        end
      ) >= 5 then now() + interval '15 minutes'
      else null
    end,
    updated_at = now()
  returning failed_attempts into v_attempts;

  if v_attempts >= 5 then
    return 'locked';
  end if;

  return 'invalid';
end;
$$;

revoke all on function public.verify_report_pin_with_rate_limit(text, text)
  from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Limites de tamanho no INSERT e UPDATE de public.reports
-- -----------------------------------------------------------------------------
create or replace function public.enforce_report_field_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if char_length(coalesce(new.title, '')) > 120 then
    raise exception 'AKI: O título pode ter no máximo 120 caracteres.';
  end if;

  if char_length(coalesce(new.description, '')) > 2000 then
    raise exception 'AKI: O relato pode ter no máximo 2000 caracteres.';
  end if;

  if char_length(coalesce(new.address, '')) > 200 then
    raise exception 'AKI: O local informado pode ter no máximo 200 caracteres.';
  end if;

  if char_length(coalesce(new.city, '')) > 100 then
    raise exception 'AKI: O nome da cidade pode ter no máximo 100 caracteres.';
  end if;

  if char_length(coalesce(new.state, '')) > 20 then
    raise exception 'AKI: O estado informado é muito longo.';
  end if;

  if char_length(coalesce(new.forward_destination, '')) > 160 then
    raise exception 'AKI: O destino de encaminhamento excedeu o limite permitido.';
  end if;

  if octet_length(coalesce(new.encrypted_payload, '')) > 32768 then
    raise exception 'AKI: Os dados protegidos excederam o limite de 32 KB.';
  end if;

  if char_length(coalesce(new.encryption_hash, '')) > 128 then
    raise exception 'AKI: Hash de criptografia inválido.';
  end if;

  if new.timeline is not null then
    if jsonb_typeof(new.timeline) <> 'array'
       or jsonb_array_length(new.timeline) > 100
       or octet_length(new.timeline::text) > 32768 then
      raise exception 'AKI: A linha do tempo excedeu o tamanho permitido.';
    end if;
  end if;

  if new.attachments is not null then
    if jsonb_typeof(new.attachments) <> 'array'
       or jsonb_array_length(new.attachments) > 20
       or octet_length(new.attachments::text) > 16384 then
      raise exception 'AKI: Os anexos excederam o tamanho permitido.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_report_field_limits on public.reports;
create trigger trg_enforce_report_field_limits
  before insert or update on public.reports
  for each row
  execute function public.enforce_report_field_limits();

-- -----------------------------------------------------------------------------
-- 4. access_logs: limite por IP, tamanho dos campos e data definida no banco
-- -----------------------------------------------------------------------------
create or replace function public.guard_access_logs_insert()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform public.check_submission_limit('access_log', interval '10 minutes', 30, 120, 1000);

  new."timestamp" := now();
  new.id := left(btrim(coalesce(new.id, '')), 80);
  new.user_name := left(btrim(coalesce(new.user_name, '')), 120);
  new.user_email := nullif(left(btrim(coalesce(new.user_email, '')), 160), '');
  new.user_role := left(btrim(coalesce(new.user_role, 'anonymous')), 20);
  new.action := left(btrim(coalesce(new.action, '')), 200);
  new.ip := left(btrim(coalesce(new.ip, '')), 64);
  new.time_zone := left(btrim(coalesce(new.time_zone, '')), 80);
  new.location := left(btrim(coalesce(new.location, '')), 120);
  new.device := left(btrim(coalesce(new.device, '')), 120);
  new.status := left(btrim(coalesce(new.status, 'sucesso')), 20);

  return new;
end;
$$;

drop trigger if exists trg_guard_access_logs_insert on public.access_logs;
create trigger trg_guard_access_logs_insert
  before insert on public.access_logs
  for each row
  execute function public.guard_access_logs_insert();

-- -----------------------------------------------------------------------------
-- 5. users: apenas cadastro autenticado (id = auth.uid(), e-mail do login) e
--    bloqueio contra alteração de role, status ou email pela própria usuária
-- -----------------------------------------------------------------------------
alter table public.users enable row level security;

drop policy if exists "Admin exclui usuárias" on public.users;
drop policy if exists "Admin ou a própria atualiza" on public.users;
drop policy if exists "Admin ou a própria lê" on public.users;
drop policy if exists "Cadastro de usuárias" on public.users;

drop policy if exists "users_select_own_or_admin" on public.users;
create policy "users_select_own_or_admin"
  on public.users for select
  to authenticated
  using (
    id::text = auth.uid()::text
    or public.is_admin()
  );

drop policy if exists "users_insert_authenticated_self" on public.users;
create policy "users_insert_authenticated_self"
  on public.users for insert
  to authenticated
  with check (
    id::text = auth.uid()::text
    and lower(coalesce(email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "users_update_own_or_admin" on public.users;
create policy "users_update_own_or_admin"
  on public.users for update
  to authenticated
  using (
    id::text = auth.uid()::text
    or public.is_admin()
  )
  with check (
    id::text = auth.uid()::text
    or public.is_admin()
  );

drop policy if exists "users_delete_admin_only" on public.users;
create policy "users_delete_admin_only"
  on public.users for delete
  to authenticated
  using (public.is_admin());

create or replace function public.guard_users_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin()
     or nullif(current_setting('request.headers', true), '') is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'user';
    new.status := 'ativo';
    new.email := lower(coalesce(auth.jwt() ->> 'email', new.email));
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.role := old.role;
    new.status := old.status;
    new.email := old.email;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_users_mutation on public.users;
create trigger trg_guard_users_mutation
  before insert or update on public.users
  for each row
  execute function public.guard_users_mutation();

commit;

-- =============================================================================
-- REVERSÃO (caso precise desfazer esta migração):
--   DROP TRIGGER IF EXISTS trg_guard_users_mutation ON public.users;
--   DROP FUNCTION IF EXISTS public.guard_users_mutation();
--   DROP POLICY IF EXISTS "users_select_own_or_admin" ON public.users;
--   DROP POLICY IF EXISTS "users_insert_authenticated_self" ON public.users;
--   DROP POLICY IF EXISTS "users_update_own_or_admin" ON public.users;
--   DROP POLICY IF EXISTS "users_delete_admin_only" ON public.users;
--   DROP TRIGGER IF EXISTS trg_guard_access_logs_insert ON public.access_logs;
--   DROP FUNCTION IF EXISTS public.guard_access_logs_insert();
--   DROP TRIGGER IF EXISTS trg_enforce_report_field_limits ON public.reports;
--   DROP FUNCTION IF EXISTS public.enforce_report_field_limits();
--   DROP FUNCTION IF EXISTS public.get_request_client_ip_hash();
--   -- Apagar a tabela pin_attempt_limits antes de reexecutar a 2026120804:
--   DROP TABLE IF EXISTS public.pin_attempt_limits;
--   -- E reexecutar supabase/migrations/2026120804_pin_strength_and_rate_limit.sql
--   -- para restaurar pin_attempt_limits e verify_report_pin_with_rate_limit anteriores.
--   -- ATENÇÃO: as políticas antigas de public.users ("Admin exclui usuárias",
--   -- "Admin ou a própria atualiza", "Admin ou a própria lê", "Cadastro de usuárias")
--   -- foram removidas e precisam ser recriadas manualmente, se necessário.
-- =============================================================================
