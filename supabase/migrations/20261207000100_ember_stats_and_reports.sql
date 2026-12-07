-- EMBER Launcher: счётчики запусков и обращения с мини-сайта.
-- Применяется в проекте Supabase lbzngogvmvhpoyknbhvp (ember-service).
--
-- Принципы:
--   * таблицы закрыты (RLS включён, anon/authenticated ничего не могут напрямую);
--   * клиент работает только через SQL-функции ember_heartbeat,
--     ember_stats, ember_submit_report и ember_my_reports;
--   * обращение живёт до ответа админа, а после ответа — ещё двое суток,
--     потом ember_cleanup_reports его удаляет.

create table if not exists public.ember_presence (
  instance_id text primary key,
  last_seen   timestamptz not null default now(),
  playing     boolean not null default false,
  with_mod    boolean not null default false,
  platform    text not null default 'java',
  created_at  timestamptz not null default now()
);

create index if not exists ember_presence_last_seen_idx on public.ember_presence (last_seen);

create table if not exists public.ember_reports (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  client_id   text not null,
  title       text not null,
  body        text not null,
  contact     text,
  app_version text,
  os          text,
  admin_reply text,
  replied_at  timestamptz
);

create index if not exists ember_reports_client_idx on public.ember_reports (client_id, created_at desc);
create index if not exists ember_reports_open_idx on public.ember_reports (created_at) where admin_reply is null;

alter table public.ember_presence enable row level security;
alter table public.ember_reports  enable row level security;

revoke all on public.ember_presence, public.ember_reports from anon, authenticated;

-- Пришёл сигнал «лаунчер работает». Идентификатор установки — случайная строка,
-- никаких аккаунтов и имён.
create or replace function public.ember_heartbeat(
  p_instance text,
  p_playing  boolean default false,
  p_mod      boolean default false,
  p_platform text default 'java'
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_instance is null or p_instance !~ '^[A-Za-z0-9-]{8,64}$' then
    raise exception 'bad instance id' using errcode = '22023';
  end if;
  insert into ember_presence (instance_id, last_seen, playing, with_mod, platform)
  values (p_instance, now(), coalesce(p_playing, false), coalesce(p_mod, false),
          case when p_platform in ('java', 'horizon', 'rustcraft') then p_platform else 'java' end)
  on conflict (instance_id) do update
    set last_seen = now(),
        playing   = excluded.playing,
        with_mod  = excluded.with_mod,
        platform  = excluded.platform;
end;
$$;

-- Счётчики для страницы. Активным считается лаунчер, подававший голос
-- последние две минуты.
create or replace function public.ember_stats()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'launchers', count(*),
    'playing',   count(*) filter (where playing),
    'withMod',   count(*) filter (where playing and with_mod),
    'at',        now()
  )
  from ember_presence
  where last_seen > now() - interval '2 minutes';
$$;

-- Новое обращение. Ограничение по времени: один клиент — не чаще раза в 30 секунд.
create or replace function public.ember_submit_report(
  p_client      text,
  p_title       text,
  p_body        text,
  p_contact     text default null,
  p_app_version text default null,
  p_os          text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent int;
  v_id     uuid;
begin
  if p_client is null or p_client !~ '^[A-Za-z0-9-]{8,64}$' then
    raise exception 'bad client id' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then
    raise exception 'title too short' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_body, ''))) < 10 then
    raise exception 'body too short' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from ember_reports
  where client_id = p_client and created_at > now() - interval '30 seconds';
  if v_recent > 0 then
    raise exception 'too many reports' using errcode = 'P0001';
  end if;

  insert into ember_reports (client_id, title, body, contact, app_version, os)
  values (
    p_client,
    left(btrim(p_title), 120),
    left(btrim(p_body), 4000),
    nullif(left(btrim(coalesce(p_contact, '')), 190), ''),
    nullif(left(btrim(coalesce(p_app_version, '')), 40), ''),
    nullif(left(btrim(coalesce(p_os, '')), 60), '')
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;

-- Свои обращения: пока нет ответа — всегда; после ответа — ещё двое суток,
-- затем обращение (и сам ответ) исчезает.
create or replace function public.ember_my_reports(p_client text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(row_to_json(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select id, title, body, contact, app_version, created_at, admin_reply, replied_at
    from ember_reports
    where client_id = p_client
      and p_client ~ '^[A-Za-z0-9-]{8,64}$'
      and (admin_reply is null
           or coalesce(replied_at, created_at) > now() - interval '2 days')
    order by created_at desc
    limit 50
  ) r;
$$;

-- Уборка: отвеченные обращения старше двух суток удаляются. Вешается на cron
-- (pg_cron) или вызывается руками; на работу сайта не влияет.
create or replace function public.ember_cleanup_reports()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from ember_reports
  where admin_reply is not null
    and coalesce(replied_at, created_at) < now() - interval '2 days';
  get diagnostics v_deleted = row_count;
  -- Заодно подчищаем молчащие лаунчеры: сутки без сигнала — запись не нужна.
  delete from ember_presence where last_seen < now() - interval '1 day';
  return v_deleted;
end;
$$;

-- Клиентские функции открываем анонимному ключу. Админ работает в SQL-редакторе
-- Supabase (там роль postgres/service_role, ограничения не мешают).
grant execute on function public.ember_heartbeat(text, boolean, boolean, text) to anon, authenticated;
grant execute on function public.ember_stats() to anon, authenticated;
grant execute on function public.ember_submit_report(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.ember_my_reports(text) to anon, authenticated;
revoke all on function public.ember_cleanup_reports() from anon, authenticated;

-- Пример ответа администратора (раскомментируйте и подставьте id):
-- update public.ember_reports
--    set admin_reply = 'Починили в 2.2.7, обновитесь',
--        replied_at  = now()
--  where id = '<uuid>';
