-- =============================================================================
-- AssédioAki — Migração 03: filtro de comentários e limite de envios no servidor
-- Execute este arquivo inteiro no SQL Editor do Supabase. Pode rodar de novo.
-- =============================================================================

begin;

create extension if not exists pgcrypto with schema extensions;

-- 1. Controle de envios. O IP nunca é gravado: só um hash com segredo,
--    apagado depois de 24 horas.
create table if not exists public.submission_salt (
  id boolean primary key default true check (id),
  salt text not null
);
insert into public.submission_salt (salt)
values (encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;

create table if not exists public.submission_limits (
  kind text not null,
  client_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists submission_limits_idx
  on public.submission_limits (kind, created_at);

alter table public.submission_salt enable row level security;
alter table public.submission_limits enable row level security;
revoke all on public.submission_salt from anon, authenticated;
revoke all on public.submission_limits from anon, authenticated;

create or replace function public.check_submission_limit(
  p_kind text,
  p_window interval,
  p_max_window integer,
  p_max_day integer,
  p_max_global integer
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text;
  v_hash text;
begin
  -- Sem cabeçalhos = comando rodado no SQL Editor, não veio do site
  if v_headers is null then
    return;
  end if;

  v_ip := coalesce(
    v_headers ->> 'cf-connecting-ip',
    btrim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)),
    'desconhecido'
  );

  select encode(extensions.digest(s.salt || v_ip, 'sha256'), 'hex')
    into v_hash
    from public.submission_salt s;

  -- Evita que envios simultâneos passem juntos pela contagem
  perform pg_advisory_xact_lock(hashtext('submission:' || p_kind));

  delete from public.submission_limits where created_at < now() - interval '24 hours';

  if (select count(*) from public.submission_limits
       where kind = p_kind and client_hash = v_hash
         and created_at > now() - p_window) >= p_max_window
     or (select count(*) from public.submission_limits
       where kind = p_kind and client_hash = v_hash) >= p_max_day then
    raise exception 'AKI: Você fez vários envios em pouco tempo. Espere um pouco e tente de novo. Em perigo, ligue 190.';
  end if;

  if (select count(*) from public.submission_limits
       where kind = p_kind and created_at > now() - p_window) >= p_max_global then
    raise exception 'AKI: Estamos recebendo muitos envios agora. Tente de novo em alguns minutos. Em perigo, ligue 190.';
  end if;

  insert into public.submission_limits (kind, client_hash) values (p_kind, v_hash);
end;
$$;

revoke all on function public.check_submission_limit(text, interval, integer, integer, integer)
  from public, anon, authenticated;

-- 2. Comentários: filtro + limite (5 a cada 10 min, 30 por dia)
create or replace function public.moderate_report_comment()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_text text;
  v_name text;
begin
  if public.is_admin() then
    return new;
  end if;

  new.content := btrim(coalesce(new.content, ''));
  new.author_name := btrim(coalesce(new.author_name, ''));
  new.ip := null;
  new.created_at := now();

  if char_length(new.content) < 2 or char_length(new.content) > 600 then
    raise exception 'AKI: O comentário precisa ter entre 2 e 600 caracteres.';
  end if;

  if char_length(new.author_name) > 60 then
    raise exception 'AKI: Use um apelido com até 60 caracteres.';
  end if;

  v_text := lower(new.content || ' ' || new.author_name);

  if v_text ~ '(https?://|www\.|wa\.me|t\.me/|bit\.ly|[a-z0-9-]+\.(com|net|org)\M)' then
    raise exception 'AKI: Para sua segurança, comentários não podem ter links.';
  end if;

  if v_text ~ '@[a-z0-9_.]{3,}' then
    raise exception 'AKI: Para proteger todas, não coloque e-mail ou perfil de rede social.';
  end if;

  if v_text ~ '([0-9][ ().-]{0,2}){8,}' then
    raise exception 'AKI: Para proteger todas, não coloque telefone ou documento.';
  end if;

  v_name := translate(lower(new.author_name),
    'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ', 'aaaaeeioooucaaaaeeiooouc');

  if v_name ~ '(\madm\M|admin|equipe|moderac|moderador|assedio ?aki|ouvidoria|policia|delegacia|ministerio publico|oficial)' then
    raise exception 'AKI: Esse apelido é reservado. Escolha outro.';
  end if;

  perform public.check_submission_limit('comentario', interval '10 minutes', 5, 30, 60);
  return new;
end;
$$;

drop trigger if exists trg_moderate_report_comment on public.report_comments;
create trigger trg_moderate_report_comment
  before insert on public.report_comments
  for each row execute function public.moderate_report_comment();

-- 3. Relatos: limite (3 por hora, 10 por dia) e situação inicial fixa
create or replace function public.limit_new_report()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if char_length(coalesce(new.title, '')) > 200
     or char_length(coalesce(new.description, '')) > 5000
     or char_length(coalesce(new.address, '')) > 600 then
    raise exception 'AKI: Algum texto do relato está grande demais. Encurte e tente de novo.';
  end if;

  new.status := 'registrada';

  perform public.check_submission_limit('relato', interval '1 hour', 3, 10, 30);
  return new;
end;
$$;

drop trigger if exists trg_limit_new_report on public.reports;
create trigger trg_limit_new_report
  before insert on public.reports
  for each row execute function public.limit_new_report();

commit;
