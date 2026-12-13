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
