-- Chow Hound Phase 1 schema, RLS, and helpers.
-- Apply in the Supabase SQL editor or with the Supabase CLI.
-- Recipe images are not stored.

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  display_name text not null,
  is_admin boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_id uuid unique,
  source_hash text,
  source_url text,
  source_text text,
  ingredients text,
  directions text,
  prep_minutes integer,
  cook_minutes integer,
  servings text,
  is_favorite boolean not null default false,
  rating smallint,
  imported_is_favorite boolean,
  imported_rating smallint,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meals_name_trimmed check (name = btrim(name) and name <> ''),
  constraint meals_rating_range check (rating is null or (rating >= 0 and rating <= 5))
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  created_at timestamptz not null default now(),
  constraint tags_name_trimmed check (name = btrim(name) and name <> '')
);

create unique index tags_name_lower_idx on public.tags (lower(name));

create table public.meal_tags (
  meal_id uuid not null references public.meals (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  origin text not null check (origin in ('import', 'app')),
  primary key (meal_id, tag_id)
);

create table public.meal_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  text text not null,
  status text not null check (status in ('pending', 'accepted', 'dismissed', 'withdrawn')),
  meal_id uuid references public.meals (id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id),
  constraint meal_suggestions_text_trimmed check (text = btrim(text) and text <> '')
);

create table public.meal_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  meal_id uuid references public.meals (id),
  body text not null,
  created_at timestamptz not null default now(),
  constraint meal_messages_body_trimmed check (body = btrim(body) and body <> ''),
  constraint meal_messages_body_len check (char_length(body) <= 2000)
);

create table public.vote_sessions (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'meal' check (type = 'meal'),
  status text not null check (status in ('draft', 'open', 'closed', 'cancelled')),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  winner_count integer not null default 3 check (winner_count >= 1),
  created_by uuid not null references public.profiles (id),
  closed_at timestamptz,
  used_random_tie_break boolean not null default false,
  created_at timestamptz not null default now(),
  constraint vote_sessions_close_after_open check (closes_at > opens_at)
);

create unique index vote_sessions_one_open_meal
  on public.vote_sessions (type)
  where type = 'meal' and status = 'open';

create table public.vote_candidates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.vote_sessions (id) on delete cascade,
  meal_id uuid not null references public.meals (id),
  is_winner boolean not null default false,
  sort_order integer not null,
  unique (session_id, meal_id)
);

create table public.votes (
  candidate_id uuid not null references public.vote_candidates (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  score smallint not null check (score in (0, 1, 2)),
  updated_at timestamptz not null default now(),
  primary key (candidate_id, user_id)
);

create table public.meal_history (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals (id),
  meal_name text not null,
  cooked_on date not null,
  recorded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create or replace function public.reject_duplicate_made_it()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.meal_history
    where meal_id = new.meal_id and cooked_on = new.cooked_on
  ) then
    raise exception 'This meal is already marked Made it today.';
  end if;
  return new;
end;
$$;

create trigger meal_history_one_made_it_per_day
before insert on public.meal_history
for each row execute function public.reject_duplicate_made_it();

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.vote_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  kind text not null check (kind in ('vote_open', 'vote_reminder', 'vote_results', 'test')),
  sent_at timestamptz not null default now()
);

create unique index notification_log_session_user_kind
  on public.notification_log (session_id, user_id, kind)
  where session_id is not null;

create table public.import_previews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  storage_path text not null,
  parsed_summary jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null check (status in ('ready', 'confirmed', 'expired', 'failed'))
);

create table public.import_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  added integer not null default 0,
  updated integer not null default 0,
  skipped integer not null default 0,
  errors jsonb not null default '[]'::jsonb
);

create table public.settings (
  id integer primary key default 1 check (id = 1),
  timezone text not null default 'America/Chicago',
  default_winner_count integer not null default 3,
  reminder_offset interval not null default interval '1 hour'
);

insert into public.settings (id) values (1);

create index meals_archived_name_idx on public.meals (is_archived, name);
create index meals_source_id_idx on public.meals (source_id);
create index meal_history_meal_cooked_idx on public.meal_history (meal_id, cooked_on desc);
create index meal_history_cooked_idx on public.meal_history (cooked_on desc);
create index meal_messages_created_idx on public.meal_messages (created_at desc);
create index vote_sessions_status_closes_idx on public.vote_sessions (status, closes_at);
create index notification_log_lookup_idx on public.notification_log (session_id, user_id, kind);

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active = true and is_admin = true
  );
$$;

create or replace function public.setup_needed()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (select 1 from public.profiles);
$$;

create or replace function public.chicago_today()
returns date
language sql
stable
as $$
  select (timezone('America/Chicago', now()))::date;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger meals_touch_updated_at
before update on public.meals
for each row execute function public.touch_updated_at();

create or replace function public.vote_progress(p_session_id uuid)
returns table (user_id uuid, display_name text, finished boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  candidate_count integer;
begin
  if not public.is_active_user() then
    raise exception 'Not signed in';
  end if;
  select count(*) into candidate_count from public.vote_candidates where session_id = p_session_id;
  return query
  select
    p.id,
    p.display_name,
    (
      select count(*) from public.votes v
      join public.vote_candidates c on c.id = v.candidate_id
      where c.session_id = p_session_id and v.user_id = p.id
    ) = candidate_count and candidate_count > 0
  from public.profiles p
  where p.is_active = true
  order by p.display_name;
end;
$$;

create or replace function public.session_is_closed(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.vote_sessions
    where id = p_session_id and status = 'closed'
  );
$$;

alter table public.profiles enable row level security;
alter table public.meals enable row level security;
alter table public.tags enable row level security;
alter table public.meal_tags enable row level security;
alter table public.meal_suggestions enable row level security;
alter table public.meal_messages enable row level security;
alter table public.vote_sessions enable row level security;
alter table public.vote_candidates enable row level security;
alter table public.votes enable row level security;
alter table public.meal_history enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
alter table public.import_previews enable row level security;
alter table public.import_runs enable row level security;
alter table public.settings enable row level security;

create policy profiles_select on public.profiles
  for select using (public.is_active_user());
create policy profiles_update_self on public.profiles
  for update using (id = auth.uid() and public.is_active_user())
  with check (id = auth.uid() and is_admin = (select p.is_admin from public.profiles p where p.id = auth.uid()));

create policy meals_select on public.meals
  for select using (public.is_active_user());
create policy meals_admin_write on public.meals
  for all using (public.is_admin()) with check (public.is_admin());

create policy tags_select on public.tags
  for select using (public.is_active_user());
create policy tags_admin_write on public.tags
  for all using (public.is_admin()) with check (public.is_admin());

create policy meal_tags_select on public.meal_tags
  for select using (public.is_active_user());
create policy meal_tags_admin_write on public.meal_tags
  for all using (public.is_admin()) with check (public.is_admin());

create policy suggestions_select on public.meal_suggestions
  for select using (public.is_active_user());
create policy suggestions_insert on public.meal_suggestions
  for insert with check (public.is_active_user() and user_id = auth.uid() and status = 'pending');
create policy suggestions_withdraw on public.meal_suggestions
  for update using (public.is_active_user() and user_id = auth.uid() and status = 'pending')
  with check (user_id = auth.uid() and status = 'withdrawn');
create policy suggestions_admin on public.meal_suggestions
  for update using (public.is_admin()) with check (public.is_admin());

create policy messages_select on public.meal_messages
  for select using (public.is_active_user());
create policy messages_insert on public.meal_messages
  for insert with check (public.is_active_user() and user_id = auth.uid());
create policy messages_admin_delete on public.meal_messages
  for delete using (public.is_admin());

create policy vote_sessions_select on public.vote_sessions
  for select using (public.is_active_user());
create policy vote_candidates_select on public.vote_candidates
  for select using (public.is_active_user());

create policy votes_select on public.votes
  for select using (
    public.is_active_user()
    and (
      user_id = auth.uid()
      or public.session_is_closed((
        select c.session_id from public.vote_candidates c where c.id = candidate_id
      ))
    )
  );
create policy votes_upsert_own on public.votes
  for insert with check (
    public.is_active_user()
    and user_id = auth.uid()
    and exists (
      select 1
      from public.vote_candidates c
      join public.vote_sessions s on s.id = c.session_id
      where c.id = candidate_id and s.status = 'open'
    )
  );
create policy votes_update_own on public.votes
  for update using (public.is_active_user() and user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.vote_candidates c
      join public.vote_sessions s on s.id = c.session_id
      where c.id = candidate_id and s.status = 'open'
    )
  );

create policy history_select on public.meal_history
  for select using (public.is_active_user());
create policy history_insert on public.meal_history
  for insert with check (
    public.is_active_user()
    and recorded_by = auth.uid()
    and cooked_on = public.chicago_today()
    and exists (select 1 from public.meals m where m.id = meal_id and m.is_archived = false)
  );
create policy history_admin_update on public.meal_history
  for update using (public.is_admin()) with check (public.is_admin());
create policy history_admin_delete on public.meal_history
  for delete using (public.is_admin());

create policy push_own on public.push_subscriptions
  for all using (public.is_active_user() and user_id = auth.uid())
  with check (public.is_active_user() and user_id = auth.uid());

create policy notification_admin_select on public.notification_log
  for select using (public.is_admin() or user_id = auth.uid());

create policy import_previews_admin on public.import_previews
  for select using (public.is_admin());
create policy import_runs_admin on public.import_runs
  for select using (public.is_admin());

create policy settings_select on public.settings
  for select using (public.is_active_user());

grant execute on function public.setup_needed() to anon, authenticated;
grant execute on function public.vote_progress(uuid) to authenticated;
grant execute on function public.chicago_today() to authenticated;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'import-zips',
  'import-zips',
  false,
  83886080,
  array['application/zip', 'application/x-zip-compressed', 'application/octet-stream']
)
on conflict (id) do update
set file_size_limit = excluded.file_size_limit,
    public = false;

create policy import_zips_admin_read on storage.objects
  for select using (bucket_id = 'import-zips' and public.is_admin());
create policy import_zips_admin_insert on storage.objects
  for insert with check (bucket_id = 'import-zips' and public.is_admin());
create policy import_zips_admin_update on storage.objects
  for update using (bucket_id = 'import-zips' and public.is_admin());
create policy import_zips_admin_delete on storage.objects
  for delete using (bucket_id = 'import-zips' and public.is_admin());
