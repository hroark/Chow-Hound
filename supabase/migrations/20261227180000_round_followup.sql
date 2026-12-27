-- Follow-up for the dinner round: all-time cooked counts, recipe search, and the still-visible published menu.
-- Apply after 20261227120000_dinner_round.sql. Recipe images are not stored.

create or replace function public.meal_cooked_counts(p_meal_ids uuid[])
returns table (meal_id uuid, cooked_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select h.meal_id, count(*)::bigint
  from public.meal_history h
  where public.is_active_user()
    and h.meal_id = any (p_meal_ids)
  group by h.meal_id;
$$;

create or replace function public.search_active_meals(
  p_query text,
  p_tag_id uuid,
  p_favorites_only boolean,
  p_limit integer,
  p_offset integer
)
returns table (
  id uuid,
  name text,
  source_id uuid,
  source_url text,
  source_text text,
  ingredients text,
  directions text,
  prep_minutes integer,
  cook_minutes integer,
  servings text,
  is_favorite boolean,
  rating smallint,
  is_archived boolean,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  needle text := nullif(btrim(coalesce(p_query, '')), '');
  page_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  page_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not public.is_active_user() then
    raise exception 'Not signed in';
  end if;

  return query
  with matched as (
    select m.*
    from public.meals m
    where m.is_archived = false
      and (needle is null or m.name ilike '%' || needle || '%')
      and (not coalesce(p_favorites_only, false) or m.is_favorite = true)
      and (
        p_tag_id is null
        or exists (
          select 1 from public.meal_tags mt
          where mt.meal_id = m.id and mt.tag_id = p_tag_id
        )
      )
  )
  select
    matched.id,
    matched.name,
    matched.source_id,
    matched.source_url,
    matched.source_text,
    matched.ingredients,
    matched.directions,
    matched.prep_minutes,
    matched.cook_minutes,
    matched.servings,
    matched.is_favorite,
    matched.rating,
    matched.is_archived,
    count(*) over ()
  from matched
  order by matched.name
  limit page_limit
  offset page_offset;
end;
$$;

create or replace function public.active_published_round_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select r.id
  from public.dinner_rounds r
  where public.is_active_user()
    and r.status = 'published'
    and (
      select max(d.planned_on)
      from public.round_dates d
      where d.round_id = r.id
    ) >= public.chicago_today()
  order by r.published_at desc nulls last
  limit 1;
$$;

revoke execute on function public.meal_cooked_counts(uuid[]) from public;
revoke execute on function public.search_active_meals(text, uuid, boolean, integer, integer) from public;
revoke execute on function public.active_published_round_id() from public;

grant execute on function public.meal_cooked_counts(uuid[]) to authenticated;
grant execute on function public.search_active_meals(text, uuid, boolean, integer, integer) to authenticated;
grant execute on function public.active_published_round_id() to authenticated;
