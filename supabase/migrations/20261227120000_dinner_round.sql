-- Dinner round flow. Meal library, import, and meal source columns stay as they are.
-- Recipe images are not stored.

create table public.dinner_rounds (
  id uuid primary key default gen_random_uuid(),
  status text not null check (status in ('suggesting', 'empty', 'voting', 'results', 'planning', 'published')),
  suggest_closes_at timestamptz not null,
  vote_closes_at timestamptz not null,
  voting_opened_at timestamptz,
  suggestions_closed_at timestamptz,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  constraint dinner_rounds_vote_after_suggest check (vote_closes_at > suggest_closes_at)
);

create unique index dinner_rounds_one_current
  on public.dinner_rounds ((true))
  where status <> 'published';

create table public.round_dates (
  round_id uuid not null references public.dinner_rounds (id) on delete cascade,
  planned_on date not null,
  primary key (round_id, planned_on)
);

create table public.round_dinners (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.dinner_rounds (id) on delete cascade,
  suggested_by uuid not null references public.profiles (id),
  display_name text not null,
  dish_key text not null,
  from_pot boolean not null default true,
  created_at timestamptz not null default now(),
  unique (round_id, dish_key),
  constraint round_dinners_name_trimmed check (display_name = btrim(display_name) and display_name <> ''),
  constraint round_dinners_key_trimmed check (dish_key = btrim(dish_key) and dish_key <> '')
);

create table public.round_dinner_dishes (
  dinner_id uuid not null references public.round_dinners (id) on delete cascade,
  meal_id uuid not null references public.meals (id),
  dish_name text not null,
  sort_order integer not null,
  primary key (dinner_id, meal_id)
);

create table public.round_votes (
  dinner_id uuid not null references public.round_dinners (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  score smallint not null check (score in (-1, 1)),
  updated_at timestamptz not null default now(),
  primary key (dinner_id, user_id)
);

create table public.round_nights (
  round_id uuid not null references public.dinner_rounds (id) on delete cascade,
  planned_on date not null,
  kind text check (kind is null or kind in ('dinner', 'leftovers', 'eating_out', 'no_plan')),
  dinner_id uuid references public.round_dinners (id),
  primary key (round_id, planned_on),
  foreign key (round_id, planned_on) references public.round_dates (round_id, planned_on) on delete cascade,
  constraint round_nights_dinner_matches_kind check (
    (kind = 'dinner' and dinner_id is not null)
    or (kind is distinct from 'dinner' and dinner_id is null)
  )
);

alter table public.notification_log
  add column if not exists round_id uuid references public.dinner_rounds (id) on delete cascade;

alter table public.notification_log drop constraint if exists notification_log_kind_check;
alter table public.notification_log
  add constraint notification_log_kind_check
  check (kind in (
    'vote_open',
    'vote_reminder',
    'vote_results',
    'test',
    'round_started',
    'menu_published'
  ));

create unique index if not exists notification_log_round_user_kind
  on public.notification_log (round_id, user_id, kind)
  where round_id is not null;

create index dinner_rounds_status_deadlines_idx
  on public.dinner_rounds (status, suggest_closes_at, vote_closes_at);
create index round_dinners_round_idx on public.round_dinners (round_id, created_at);
create index round_votes_user_idx on public.round_votes (user_id);

create or replace function public.round_results_visible(p_dinner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.round_dinners d
    join public.dinner_rounds r on r.id = d.round_id
    where d.id = p_dinner_id
      and r.status in ('results', 'planning', 'published')
  );
$$;

alter table public.dinner_rounds enable row level security;
alter table public.round_dates enable row level security;
alter table public.round_dinners enable row level security;
alter table public.round_dinner_dishes enable row level security;
alter table public.round_votes enable row level security;
alter table public.round_nights enable row level security;

create policy dinner_rounds_select on public.dinner_rounds
  for select using (public.is_active_user());
create policy round_dates_select on public.round_dates
  for select using (public.is_active_user());
create policy round_dinners_select on public.round_dinners
  for select using (public.is_active_user());
create policy round_dinner_dishes_select on public.round_dinner_dishes
  for select using (public.is_active_user());

create policy round_votes_select on public.round_votes
  for select using (
    public.is_active_user()
    and (
      user_id = auth.uid()
      or public.round_results_visible(dinner_id)
    )
  );

create policy round_nights_select on public.round_nights
  for select using (
    public.is_active_user()
    and (
      public.is_admin()
      or exists (
        select 1 from public.dinner_rounds r
        where r.id = round_id and r.status = 'published'
      )
    )
  );

grant select on table public.dinner_rounds to authenticated;
grant select on table public.round_dates to authenticated;
grant select on table public.round_dinners to authenticated;
grant select on table public.round_dinner_dishes to authenticated;
grant select on table public.round_votes to authenticated;
grant select on table public.round_nights to authenticated;

grant all on table public.dinner_rounds to service_role;
grant all on table public.round_dates to service_role;
grant all on table public.round_dinners to service_role;
grant all on table public.round_dinner_dishes to service_role;
grant all on table public.round_votes to service_role;
grant all on table public.round_nights to service_role;

revoke execute on function public.round_results_visible(uuid) from public;
grant execute on function public.round_results_visible(uuid) to authenticated;
