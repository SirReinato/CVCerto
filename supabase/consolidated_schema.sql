-- ==============================================================================
-- CV CERTO - SCHEMA CONSOLIDADO COMPLETO (EXECUTAR NO SQL EDITOR DO SUPABASE)
-- Cria todas as 17 tabelas, RLS, Triggers, Storage Buckets e Perfil Retroativo
-- ==============================================================================

-- 1. Extensões Essenciais
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- 2. Enums do Sistema
do $$ begin
  create type app_role as enum ('user', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type work_model as enum ('presencial', 'hibrido', 'remoto');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type application_status as enum (
    'rascunho',
    'curriculo_gerado',
    'curriculo_enviado',
    'triagem_inicial',
    'contato_rh',
    'entrevista_tecnica',
    'entrevista_gestor',
    'aguardando_retorno',
    'aprovado',
    'reprovado',
    'desistencia'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type fact_type as enum (
    'experience',
    'education',
    'certification',
    'skill',
    'project',
    'language',
    'personal_info'
  );
exception when duplicate_object then null;
end $$;

-- 3. Tabela de Perfis Públicos (1:1 com auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  target_role text,
  phone text,
  city text,
  age text,
  linkedin_url text,
  github_url text,
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  daily_ai_quota int not null default 10 check (daily_ai_quota >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Tabela de Papéis (RBAC)
create table if not exists public.user_roles (
  user_id uuid references public.profiles(id) on delete cascade,
  role app_role not null default 'user',
  primary key (user_id, role)
);

-- 5. Tabela de Currículos Originais
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  storage_path text not null,
  parsed_json jsonb,
  review_status text not null default 'pendente',
  created_at timestamptz not null default now()
);

-- 6. Tabela do Perfil Mestre (Fatos Atômicos Reais)
create table if not exists public.master_facts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type fact_type not null,
  data jsonb not null,
  source_resume_id uuid references public.resumes(id) on delete set null,
  position int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_master_facts_user_type on public.master_facts(user_id, type);

-- 7. Tabela de Templates de Currículo
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  code text not null,
  name text not null,
  config jsonb not null default '{}',
  reference_pdf_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 8. Empresas e Contatos de Recrutadores (Mini CRM)
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  website text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.recruiter_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  name text not null,
  email text,
  phone text,
  linkedin_url text,
  notes text,
  created_at timestamptz not null default now()
);

-- 9. Vagas Cadastradas (Texto da Vaga + Análise Gemini)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  title text not null,
  source_url text,
  raw_description text not null,
  analysis jsonb,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_jobs_user_open on public.jobs(user_id, is_open);
create index if not exists idx_jobs_title_trgm on public.jobs using gin (title gin_trgm_ops);

-- 10. Candidaturas (Processo Seletivo do Mini CRM)
create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  recruiter_id uuid references public.recruiter_contacts(id) on delete set null,
  status application_status not null default 'rascunho',
  match_overall numeric(5,2),
  match_technical numeric(5,2),
  match_behavioral numeric(5,2),
  salary_range_min numeric(12,2),
  salary_range_max numeric(12,2),
  salary_offered numeric(12,2),
  work_schedule text,
  work_model work_model default 'hibrido',
  benefits text,
  notes text,
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_applications_user_status on public.job_applications(user_id, status);
create index if not exists idx_applications_user_applied on public.job_applications(user_id, applied_at);

-- 11. Versões Geradas de Currículo
create table if not exists public.resume_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.job_applications(id) on delete cascade,
  template_id uuid references public.templates(id),
  version int not null default 1,
  content jsonb not null,
  pdf_path text,
  ats_score numeric(5,2),
  validation_report jsonb,
  status text not null default 'rascunho',
  was_sent boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_resume_versions_user on public.resume_versions(user_id, created_at desc);

-- 12. Histórico de Mudanças de Status (CRM)
create table if not exists public.application_status_history (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.job_applications(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  from_status application_status,
  to_status application_status not null,
  note text,
  changed_at timestamptz not null default now()
);

create index if not exists idx_status_history_app on public.application_status_history(application_id, changed_at);

-- 13. Conexões Microsoft Graph / Outlook
create table if not exists public.ms_connections (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ms_account_email text not null,
  refresh_token_encrypted text not null,
  scopes text[] not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 14. Log de E-mails Enviados pelo Outlook
create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.job_applications(id) on delete set null,
  resume_version_id uuid references public.resume_versions(id) on delete set null,
  to_email text not null,
  subject text not null,
  body text not null,
  status text not null,
  error text,
  graph_message_id text,
  sent_at timestamptz not null default now()
);

create index if not exists idx_email_logs_user on public.email_logs(user_id, sent_at desc);

-- 15. Auditoria de Gerações por IA
create table if not exists public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id uuid references public.job_applications(id) on delete set null,
  kind text not null,
  model text not null,
  prompt_version text not null,
  input_tokens int,
  output_tokens int,
  cost_usd numeric(10,6),
  request jsonb,
  response jsonb,
  created_at timestamptz not null default now()
);

-- 15b. Controle Diário do Radar de Vagas IA
create table if not exists public.daily_job_radar_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  run_date date not null,
  status text not null check (status in ('running', 'completed', 'failed')),
  source text not null default 'adzuna_br',
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, run_date)
);

-- 15c. Vagas Descobertas e Triagem Preliminar do Radar IA
create table if not exists public.daily_job_radar_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  run_id uuid references public.daily_job_radar_runs(id) on delete set null,
  source text not null default 'adzuna_br',
  external_id text not null,
  fingerprint text not null,
  title text not null,
  company_name text not null,
  location_raw text not null,
  work_model work_model not null,
  is_brasilia_df boolean not null default false,
  summary_snippet text not null,
  source_url text not null,
  published_at timestamptz,
  expires_at timestamptz,
  direct_fit_score int not null check (direct_fit_score between 0 and 100),
  adaptability_score int not null check (adaptability_score between 0 and 100),
  fit_category text not null check (fit_category in ('aderente', 'adaptavel', 'baixa_aderencia')),
  matched_facts text[] not null default '{}',
  adaptability_notes text not null default '',
  triage_status text not null default 'nova' check (triage_status in ('nova', 'salva_kanban', 'descartada')),
  linked_application_id uuid references public.job_applications(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);

create index if not exists idx_daily_job_radar_items_user_triage
  on public.daily_job_radar_items(user_id, triage_status, created_at desc);

-- 15c. Controle Atômico de Cota Diária de IA (corte America/Sao_Paulo)
create table if not exists public.ai_daily_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  usage_date date not null default (timezone('America/Sao_Paulo', now())::date),
  used_count int not null default 0 check (used_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

-- ==============================================================================
-- 16. INSERIR PERFIS RETROATIVOS PARA CONTAS JÁ CRIADAS
-- ==============================================================================
insert into public.profiles (id, full_name)
select
  id,
  coalesce(nullif(trim(raw_user_meta_data->>'full_name'), ''), '')
from auth.users
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select id, 'user'::app_role
from auth.users
on conflict do nothing;

-- ==============================================================================
-- 17. TRIGGERS, FUNÇÕES DE RBAC & RPCs ATÔMICAS
-- ==============================================================================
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

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Trigger de Histórico de Mudança de Status
create or replace function public.handle_application_status_change()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (old.status is distinct from new.status) then
    insert into public.application_status_history (
      application_id,
      user_id,
      from_status,
      to_status,
      note
    ) values (
      new.id,
      new.user_id,
      old.status,
      new.status,
      'Transição de status da candidatura'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_application_status_changed on public.job_applications;
create trigger on_application_status_changed
  after update on public.job_applications
  for each row execute procedure public.handle_application_status_change();

-- Trigger reutilizável de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_daily_job_radar_items_updated_at on public.daily_job_radar_items;
create trigger trg_daily_job_radar_items_updated_at
  before update on public.daily_job_radar_items
  for each row execute procedure public.set_updated_at();

-- ==============================================================================
-- 18. ROW LEVEL SECURITY (RLS)
-- ==============================================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.resumes enable row level security;
alter table public.master_facts enable row level security;
alter table public.templates enable row level security;
alter table public.companies enable row level security;
alter table public.recruiter_contacts enable row level security;
alter table public.jobs enable row level security;
alter table public.job_applications enable row level security;
alter table public.resume_versions enable row level security;
alter table public.application_status_history enable row level security;
alter table public.ms_connections enable row level security;
alter table public.email_logs enable row level security;
alter table public.ai_generations enable row level security;
alter table public.daily_job_radar_runs enable row level security;
alter table public.daily_job_radar_items enable row level security;
alter table public.ai_daily_usage enable row level security;

-- Policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;

drop policy if exists "profiles_select_supervisor" on public.profiles;
create policy "profiles_select_supervisor" on public.profiles for select using (public.is_supervisor(auth.uid()));

drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select using (auth.uid() = user_id);

drop policy if exists "user_roles_select_supervisor" on public.user_roles;
create policy "user_roles_select_supervisor" on public.user_roles for select using (public.is_supervisor(auth.uid()));

drop policy if exists "ai_daily_usage_select_own" on public.ai_daily_usage;
create policy "ai_daily_usage_select_own" on public.ai_daily_usage for select using (auth.uid() = user_id);

drop policy if exists "ai_daily_usage_select_supervisor" on public.ai_daily_usage;
create policy "ai_daily_usage_select_supervisor" on public.ai_daily_usage for select using (public.is_supervisor(auth.uid()));

drop policy if exists "resumes_all_own" on public.resumes;
create policy "resumes_all_own" on public.resumes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "master_facts_all_own" on public.master_facts;
create policy "master_facts_all_own" on public.master_facts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "templates_select" on public.templates;
create policy "templates_select" on public.templates for select using (user_id is null or auth.uid() = user_id);

drop policy if exists "templates_modify_own" on public.templates;
create policy "templates_modify_own" on public.templates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "companies_all_own" on public.companies;
create policy "companies_all_own" on public.companies for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "recruiter_contacts_all_own" on public.recruiter_contacts;
create policy "recruiter_contacts_all_own" on public.recruiter_contacts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "jobs_all_own" on public.jobs;
create policy "jobs_all_own" on public.jobs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "job_applications_all_own" on public.job_applications;
create policy "job_applications_all_own" on public.job_applications for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "job_applications_select_supervisor" on public.job_applications;
create policy "job_applications_select_supervisor" on public.job_applications for select using (public.is_supervisor(auth.uid()));

drop policy if exists "resume_versions_all_own" on public.resume_versions;
create policy "resume_versions_all_own" on public.resume_versions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "status_history_select_own" on public.application_status_history;
create policy "status_history_select_own" on public.application_status_history for select using (auth.uid() = user_id);

drop policy if exists "ms_connections_supervisor_own" on public.ms_connections;
create policy "ms_connections_supervisor_own" on public.ms_connections for all using (auth.uid() = user_id and public.is_supervisor(auth.uid())) with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "email_logs_all_own" on public.email_logs;
drop policy if exists "email_logs_supervisor_own" on public.email_logs;
create policy "email_logs_supervisor_own" on public.email_logs for all using (auth.uid() = user_id and public.is_supervisor(auth.uid())) with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "ai_generations_all_own" on public.ai_generations;
create policy "ai_generations_all_own" on public.ai_generations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_job_radar_runs_select_own" on public.daily_job_radar_runs;
drop policy if exists "daily_job_radar_runs_supervisor_own" on public.daily_job_radar_runs;
create policy "daily_job_radar_runs_supervisor_own" on public.daily_job_radar_runs for select using (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "daily_job_radar_items_select_own" on public.daily_job_radar_items;
drop policy if exists "daily_job_radar_items_select_supervisor_own" on public.daily_job_radar_items;
create policy "daily_job_radar_items_select_supervisor_own" on public.daily_job_radar_items for select using (auth.uid() = user_id and public.is_supervisor(auth.uid()));

drop policy if exists "daily_job_radar_items_update_own" on public.daily_job_radar_items;
drop policy if exists "daily_job_radar_items_update_supervisor_own" on public.daily_job_radar_items;
create policy "daily_job_radar_items_update_supervisor_own" on public.daily_job_radar_items for update using (auth.uid() = user_id and public.is_supervisor(auth.uid())) with check (auth.uid() = user_id and public.is_supervisor(auth.uid()));

-- ==============================================================================
-- 19. BUCKETS DE ARMAZENAMENTO (STORAGE)
-- ==============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values 
  ('curriculos_originais', 'curriculos_originais', false, 10485760, array['application/pdf']),
  ('curriculos_gerados', 'curriculos_gerados', false, 10485760, array['application/pdf']),
  ('templates_pdf', 'templates_pdf', false, 10485760, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "originais_owner_access" on storage.objects;
create policy "originais_owner_access" on storage.objects
for all using (
  bucket_id = 'curriculos_originais' 
  and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'curriculos_originais' 
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "gerados_owner_access" on storage.objects;
create policy "gerados_owner_access" on storage.objects
for all using (
  bucket_id = 'curriculos_gerados' 
  and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'curriculos_gerados' 
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "templates_pdf_read" on storage.objects;
create policy "templates_pdf_read" on storage.objects
for select using (
  bucket_id = 'templates_pdf' 
  and auth.role() = 'authenticated'
);

alter type public.application_status add value if not exists 'vaga_encerrada';

create or replace function public.save_radar_application(p_radar_item_id uuid)
returns public.job_applications
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.daily_job_radar_items;
  v_application public.job_applications;
  v_company_id uuid;
  v_job_id uuid;
begin
  select * into strict v_item
  from public.daily_job_radar_items
  where id = p_radar_item_id and user_id = v_user_id
  for update;

  if v_item.linked_application_id is not null then
    select * into strict v_application
    from public.job_applications
    where id = v_item.linked_application_id and user_id = v_user_id;
    return v_application;
  end if;

  if v_item.triage_status in ('descartada', 'salva_kanban')
    or v_item.expires_at <= now() then
    raise exception 'A vaga não está disponível no Radar.';
  end if;

  insert into public.companies (user_id, name)
  values (v_user_id, v_item.company_name)
  on conflict (user_id, name) do nothing;

  select id into strict v_company_id from public.companies
  where user_id = v_user_id and name = v_item.company_name;

  insert into public.jobs (user_id, company_id, title, source_url, raw_description)
  values (v_user_id, v_company_id, v_item.title, v_item.source_url, v_item.summary_snippet)
  returning id into v_job_id;

  insert into public.job_applications (user_id, job_id, work_model, notes)
  values (v_user_id, v_job_id, v_item.work_model, nullif(v_item.adaptability_notes, ''))
  returning * into v_application;

  update public.daily_job_radar_items
  set triage_status = 'salva_kanban', linked_application_id = v_application.id
  where id = v_item.id;

  return v_application;
end;
$$;

revoke execute on function public.save_radar_application(uuid) from public, anon;
grant execute on function public.save_radar_application(uuid) to authenticated;

create or replace function public.save_application_resume(
  p_application_id uuid,
  p_description text,
  p_source_url text,
  p_analysis jsonb,
  p_resume jsonb,
  p_validation_report jsonb
)
returns public.job_applications
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_application public.job_applications;
  v_version int;
begin
  update public.job_applications
  set status = case when status = 'rascunho' then 'curriculo_gerado' else status end,
      match_overall = (p_analysis #>> '{matchScores,overall}')::numeric,
      match_technical = (p_analysis #>> '{matchScores,technical}')::numeric,
      match_behavioral = (p_analysis #>> '{matchScores,behavioral}')::numeric
  where id = p_application_id and user_id = v_user_id
  returning * into strict v_application;

  update public.jobs
  set raw_description = p_description, source_url = p_source_url, analysis = p_analysis
  where id = v_application.job_id and user_id = v_user_id
  returning id into strict v_application.job_id;

  select coalesce(max(version), 0) + 1 into v_version
  from public.resume_versions
  where application_id = p_application_id and user_id = v_user_id;

  insert into public.resume_versions (
    user_id, application_id, version, content, ats_score, validation_report, status
  )
  values (
    v_user_id, p_application_id, v_version, p_resume, v_application.match_overall,
    p_validation_report, 'aprovado'
  );

  return v_application;
end;
$$;

revoke execute on function public.save_application_resume(uuid, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_application_resume(uuid, text, text, jsonb, jsonb, jsonb) to authenticated;
