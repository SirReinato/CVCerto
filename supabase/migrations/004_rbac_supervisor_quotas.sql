-- ==============================================================================
-- CVCerto — Migration 004: RBAC (user/admin), Cotas Diárias de IA & RPCs Atômicas
-- ==============================================================================

-- 1. Evolução segura de public.profiles (sem dados pessoais hardcoded)
alter table public.profiles
  add column if not exists is_active boolean not null default true,
  add column if not exists must_change_password boolean not null default false,
  add column if not exists daily_ai_quota int not null default 10;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_daily_ai_quota_non_negative'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_daily_ai_quota_non_negative check (daily_ai_quota >= 0);
  end if;
end $$;

-- 2. Função auxiliar de verificação de Supervisor (reutiliza app_role = 'admin')
create or replace function public.is_supervisor(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = uid
      and ur.role = 'admin'
  );
$$;

revoke all on function public.is_supervisor(uuid) from public;
grant execute on function public.is_supervisor(uuid) to authenticated, service_role;

-- 3. Trigger handle_new_user() limpo (auto-cadastro nasce is_active = false)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_is_active boolean;
  v_must_change boolean;
  v_quota int;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), '');
  v_is_active := coalesce((new.raw_user_meta_data->>'created_by_supervisor')::boolean, false);
  v_must_change := coalesce((new.raw_user_meta_data->>'must_change_password')::boolean, false);
  v_quota := greatest(coalesce((new.raw_user_meta_data->>'daily_ai_quota')::int, 10), 0);

  insert into public.profiles (
    id,
    full_name,
    is_active,
    must_change_password,
    daily_ai_quota
  )
  values (
    new.id,
    v_full_name,
    v_is_active,
    v_must_change,
    v_quota
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict do nothing;

  return new;
end;
$$;

-- 4. Tabela de Controle Atômico de Cota Diária de IA (corte America/Sao_Paulo)
create table if not exists public.ai_daily_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  usage_date date not null default (timezone('America/Sao_Paulo', now())::date),
  used_count int not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.ai_daily_usage enable row level security;

-- 5. RPC Atômica: consume_ai_quota (exclusiva para service_role / Edge Functions)
create or replace function public.consume_ai_quota(p_user_id uuid)
returns table (
  allowed boolean,
  used_count int,
  daily_limit int,
  remaining int
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_active boolean;
  v_limit int;
  v_is_sup boolean;
  v_today date := timezone('America/Sao_Paulo', now())::date;
  v_used int := 0;
begin
  select p.is_active, p.daily_ai_quota
    into v_is_active, v_limit
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found or not v_is_active then
    return query select false, 0, 0, 0;
    return;
  end if;

  v_is_sup := public.is_supervisor(p_user_id);

  if v_is_sup then
    insert into public.ai_daily_usage (user_id, usage_date, used_count, updated_at)
    values (p_user_id, v_today, 1, now())
    on conflict (user_id, usage_date)
    do update set
      used_count = public.ai_daily_usage.used_count + 1,
      updated_at = now()
    returning public.ai_daily_usage.used_count into v_used;

    return query select true, v_used, v_limit, 999999;
    return;
  end if;

  if v_limit <= 0 then
    select coalesce(u.used_count, 0)
      into v_used
    from public.ai_daily_usage u
    where u.user_id = p_user_id
      and u.usage_date = v_today;

    return query select false, coalesce(v_used, 0), v_limit, 0;
    return;
  end if;

  insert into public.ai_daily_usage (user_id, usage_date, used_count, updated_at)
  values (p_user_id, v_today, 1, now())
  on conflict (user_id, usage_date)
  do update set
    used_count = public.ai_daily_usage.used_count + 1,
    updated_at = now()
  where public.ai_daily_usage.used_count < v_limit
  returning public.ai_daily_usage.used_count into v_used;

  if found then
    return query select true, v_used, v_limit, greatest(v_limit - v_used, 0);
    return;
  end if;

  select coalesce(u.used_count, v_limit)
    into v_used
  from public.ai_daily_usage u
  where u.user_id = p_user_id
    and u.usage_date = v_today;

  return query select false, coalesce(v_used, v_limit), v_limit, 0;
end;
$$;

revoke all on function public.consume_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid) to service_role;

-- 6. RPC Transacional: save_master_profile (atualiza profiles + master_facts atomicamente)
create or replace function public.save_master_profile(p_profile jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_active boolean;
  v_pi jsonb := coalesce(p_profile->'personalInfo', '{}'::jsonb);
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select p.is_active
    into v_is_active
  from public.profiles p
  where p.id = v_uid;

  if not found or not v_is_active then
    raise exception 'Conta inativa ou aguardando aprovação do supervisor.';
  end if;

  update public.profiles
  set
    full_name = coalesce(nullif(trim(v_pi->>'fullName'), ''), ''),
    target_role = nullif(trim(v_pi->>'targetRoleOrTags'), ''),
    phone = nullif(trim(v_pi->>'phone'), ''),
    city = nullif(trim(v_pi->>'city'), ''),
    age = nullif(trim(v_pi->>'age'), ''),
    linkedin_url = nullif(trim(v_pi->>'linkedin'), ''),
    github_url = nullif(trim(v_pi->>'github'), ''),
    updated_at = now()
  where id = v_uid;

  delete from public.master_facts
  where user_id = v_uid;

  insert into public.master_facts (user_id, type, data, position)
  values (
    v_uid,
    'personal_info',
    jsonb_build_object(
      'personalInfo', v_pi,
      'summary', coalesce(p_profile->'summary', '""'::jsonb),
      'languages', coalesce(p_profile->'languages', '[]'::jsonb),
      'additionalInfo', coalesce(p_profile->'additionalInfo', '[]'::jsonb)
    ),
    0
  );

  insert into public.master_facts (user_id, type, data, position)
  select v_uid, 'experience', elem, 10 + (ord::int - 1)
  from jsonb_array_elements(coalesce(p_profile->'experiences', '[]'::jsonb)) with ordinality as t(elem, ord);

  insert into public.master_facts (user_id, type, data, position)
  select v_uid, 'education', elem, 30 + (ord::int - 1)
  from jsonb_array_elements(coalesce(p_profile->'education', '[]'::jsonb)) with ordinality as t(elem, ord);

  insert into public.master_facts (user_id, type, data, position)
  select v_uid, 'certification', elem, 50 + (ord::int - 1)
  from jsonb_array_elements(coalesce(p_profile->'certifications', '[]'::jsonb)) with ordinality as t(elem, ord);

  insert into public.master_facts (user_id, type, data, position)
  select v_uid, 'skill', elem, 70 + (ord::int - 1)
  from jsonb_array_elements(coalesce(p_profile->'skills', '[]'::jsonb)) with ordinality as t(elem, ord);

  insert into public.master_facts (user_id, type, data, position)
  select v_uid, 'project', elem, 90 + (ord::int - 1)
  from jsonb_array_elements(coalesce(p_profile->'projects', '[]'::jsonb)) with ordinality as t(elem, ord);
end;
$$;

revoke all on function public.save_master_profile(jsonb) from public;
grant execute on function public.save_master_profile(jsonb) to authenticated, service_role;

-- 7. RPC: clear_must_change_password
create or replace function public.clear_must_change_password()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_active boolean;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select p.is_active
    into v_is_active
  from public.profiles p
  where p.id = v_uid;

  if not found or not v_is_active then
    raise exception 'Conta inativa.';
  end if;

  update public.profiles
  set
    must_change_password = false,
    updated_at = now()
  where id = v_uid;
end;
$$;

revoke all on function public.clear_must_change_password() from public;
grant execute on function public.clear_must_change_password() to authenticated, service_role;

-- 8. Endurecimento de Políticas RLS
-- Remove mutação direta em public.profiles (previne auto-escalação de cota/status/senha)
drop policy if exists "profiles_update_own" on public.profiles;

drop policy if exists "profiles_select_supervisor" on public.profiles;
create policy "profiles_select_supervisor"
  on public.profiles for select
  using (public.is_supervisor(auth.uid()));

-- Políticas SELECT para user_roles
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own"
  on public.user_roles for select
  using (auth.uid() = user_id);

drop policy if exists "user_roles_select_supervisor" on public.user_roles;
create policy "user_roles_select_supervisor"
  on public.user_roles for select
  using (public.is_supervisor(auth.uid()));

-- Políticas SELECT para ai_daily_usage (zero escrita client-side)
drop policy if exists "ai_daily_usage_select_own" on public.ai_daily_usage;
create policy "ai_daily_usage_select_own"
  on public.ai_daily_usage for select
  using (auth.uid() = user_id);

drop policy if exists "ai_daily_usage_select_supervisor" on public.ai_daily_usage;
create policy "ai_daily_usage_select_supervisor"
  on public.ai_daily_usage for select
  using (public.is_supervisor(auth.uid()));

-- Leitura de métricas de candidaturas pelo Supervisor
drop policy if exists "job_applications_select_supervisor" on public.job_applications;
create policy "job_applications_select_supervisor"
  on public.job_applications for select
  using (public.is_supervisor(auth.uid()));

-- Restringir Outlook (ms_connections, email_logs) e Radar Diário IA exclusivamente ao Supervisor dono
drop policy if exists "ms_connections_supervisor_own" on public.ms_connections;
create policy "ms_connections_supervisor_own"
  on public.ms_connections for all
  using (auth.uid() = user_id and public.is_supervisor(auth.uid()))
  with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "email_logs_all_own" on public.email_logs;
drop policy if exists "email_logs_supervisor_own" on public.email_logs;
create policy "email_logs_supervisor_own"
  on public.email_logs for all
  using (auth.uid() = user_id and public.is_supervisor(auth.uid()))
  with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "daily_job_radar_runs_select_own" on public.daily_job_radar_runs;
drop policy if exists "daily_job_radar_runs_supervisor_own" on public.daily_job_radar_runs;
create policy "daily_job_radar_runs_supervisor_own"
  on public.daily_job_radar_runs for select
  using (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "daily_job_radar_items_select_own" on public.daily_job_radar_items;
drop policy if exists "daily_job_radar_items_select_supervisor_own" on public.daily_job_radar_items;
create policy "daily_job_radar_items_select_supervisor_own"
  on public.daily_job_radar_items for select
  using (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "daily_job_radar_items_update_own" on public.daily_job_radar_items;
drop policy if exists "daily_job_radar_items_update_supervisor_own" on public.daily_job_radar_items;
create policy "daily_job_radar_items_update_supervisor_own"
  on public.daily_job_radar_items for update
  using (auth.uid() = user_id and public.is_supervisor(auth.uid()))
  with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

-- Nota de promoção inicial (executar manualmente no SQL Editor após deploy, sem PII versionado):
-- delete from public.user_roles where user_id = (select id from auth.users where email = '<SUPERVISOR_EMAIL>') and role = 'user';
-- insert into public.user_roles (user_id, role) select id, 'admin'::app_role from auth.users where email = '<SUPERVISOR_EMAIL>' on conflict do nothing;
