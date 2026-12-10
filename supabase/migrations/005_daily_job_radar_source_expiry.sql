alter table public.daily_job_radar_items
  add column if not exists expires_at timestamptz;
