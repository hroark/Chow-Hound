-- Return every published menu whose last date has not passed, earliest first.
-- Apply after 20261227180000_round_followup.sql.

create or replace function public.active_published_round_ids()
returns table (round_id uuid, first_on date, last_on date)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, min(d.planned_on), max(d.planned_on)
  from public.dinner_rounds r
  join public.round_dates d on d.round_id = r.id
  where public.is_active_user()
    and r.status = 'published'
  group by r.id
  having max(d.planned_on) >= public.chicago_today()
  order by min(d.planned_on), max(d.planned_on), r.published_at nulls last;
$$;

revoke execute on function public.active_published_round_ids() from public;
grant execute on function public.active_published_round_ids() to authenticated;
