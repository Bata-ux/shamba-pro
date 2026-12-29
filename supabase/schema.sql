-- Shamba Pro: run this once in the Supabase SQL editor of a new project.
-- It is safe to run again.

create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  join_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  created_at timestamptz not null default now()
);

create table if not exists public.farm_members (
  farm_id uuid not null references public.farms on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (farm_id, user_id)
);
create index if not exists farm_members_user on public.farm_members (user_id);

-- Every farm record of every kind. The app works from its own copy on the phone;
-- this table is where phones meet.
create table if not exists public.records (
  farm_id uuid not null references public.farms on delete cascade,
  kind text not null check (length(kind) <= 40),
  id text not null check (length(id) <= 200),
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  server_at timestamptz not null default clock_timestamp(),
  primary key (farm_id, kind, id)
);
create index if not exists records_pull on public.records (farm_id, server_at, kind, id);

create table if not exists public.assistant_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null default current_date,
  n int not null default 0,
  primary key (user_id, day)
);

create or replace function public.is_member(p_farm uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.farm_members where farm_id = p_farm and user_id = auth.uid());
$$;

create or replace function public.is_owner(p_farm uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.farm_members where farm_id = p_farm and user_id = auth.uid() and role = 'owner');
$$;

alter table public.farms enable row level security;
alter table public.farm_members enable row level security;
alter table public.records enable row level security;
alter table public.assistant_usage enable row level security;

drop policy if exists "members read their farm" on public.farms;
create policy "members read their farm" on public.farms for select to authenticated using (public.is_member(id));
drop policy if exists "members see each other" on public.farm_members;
create policy "members see each other" on public.farm_members for select to authenticated using (public.is_member(farm_id));
drop policy if exists "owners remove members" on public.farm_members;
create policy "owners remove members" on public.farm_members for delete to authenticated
  using (public.is_owner(farm_id) and user_id <> auth.uid());
drop policy if exists "members read records" on public.records;
create policy "members read records" on public.records for select to authenticated using (public.is_member(farm_id));
drop policy if exists "members add records" on public.records;
create policy "members add records" on public.records for insert to authenticated with check (public.is_member(farm_id));
drop policy if exists "members change records" on public.records;
create policy "members change records" on public.records for update to authenticated
  using (public.is_member(farm_id)) with check (public.is_member(farm_id));

-- The join code is left out of the readable columns: only owners get it, through farm_code().
revoke all on public.farms, public.farm_members, public.records, public.assistant_usage from anon, authenticated;
grant select (id, name, created_at) on public.farms to authenticated;
grant select, delete on public.farm_members to authenticated;
grant select, insert, update on public.records to authenticated;

create or replace function public.create_farm(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.farm_members where user_id = auth.uid() and role = 'owner') >= 20 then
    raise exception 'too many farms';
  end if;
  insert into public.farms (name) values (p_name) returning id into v_id;
  insert into public.farm_members (farm_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

create or replace function public.join_farm(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into v_id from public.farms where join_code = upper(trim(p_code));
  if v_id is null then raise exception 'no farm has that code'; end if;
  insert into public.farm_members (farm_id, user_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

-- Owners read the code, or replace it so that the old one stops working.
create or replace function public.farm_code(p_farm uuid, p_new boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_owner(p_farm) then raise exception 'only the owner can share the farm'; end if;
  if p_new then
    update public.farms set join_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) where id = p_farm;
  end if;
  select join_code into v_code from public.farms where id = p_farm;
  return v_code;
end $$;

-- Newest edit wins. Runs as the caller, so the policies above still apply.
-- A phone whose clock is far ahead is held to the server's time.
create or replace function public.push_records(p_farm uuid, p_rows jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.records as r (farm_id, kind, id, data, updated_at, deleted, server_at)
  select p_farm, x.kind, x.id, x.data,
    least(x.updated_at, (extract(epoch from clock_timestamp()) * 1000)::bigint + 300000), x.deleted, clock_timestamp()
  from jsonb_to_recordset(p_rows) as x(kind text, id text, data jsonb, updated_at bigint, deleted boolean)
  on conflict (farm_id, kind, id) do update
    set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, server_at = excluded.server_at
    where excluded.updated_at >= r.updated_at;
$$;

-- Counts a question to the assistant; false once today's 40 are used up.
create or replace function public.use_assistant() returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if auth.uid() is null then return false; end if;
  insert into public.assistant_usage as a (user_id, n) values (auth.uid(), 1)
    on conflict (user_id, day) do update set n = a.n + 1 returning n into v_n;
  return v_n <= 40;
end $$;

revoke execute on function public.create_farm(text), public.join_farm(text), public.farm_code(uuid, boolean),
  public.push_records(uuid, jsonb), public.use_assistant(), public.is_member(uuid), public.is_owner(uuid) from public, anon;
grant execute on function public.create_farm(text), public.join_farm(text), public.farm_code(uuid, boolean),
  public.push_records(uuid, jsonb), public.use_assistant(), public.is_member(uuid), public.is_owner(uuid) to authenticated;
