begin;

create or replace function public.sync_report_geom()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  -- sem lat ou lng, o geom fica vazio
  new.geom := st_setsrid(st_makepoint(new.lng, new.lat), 4326);
  return new;
end;
$$;

-- o nome com "zz" faz rodar depois dos outros gatilhos
drop trigger if exists zz_sync_report_geom on public.reports;
create trigger zz_sync_report_geom
  before insert or update on public.reports
  for each row execute function public.sync_report_geom();

update public.reports set lat = lat
where geom is not null or lat is not null;

commit;
