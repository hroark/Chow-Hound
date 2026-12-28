-- A round is one Pot with one end time. Meals are not tied to days.
-- Apply after 20261227190000_open_published_menus.sql, together with the matching
-- dinner-round and vote-tick functions.
--
-- suggest_closes_at and vote_closes_at now always hold the same end time.
-- round_dates and round_nights are no longer read or written. They are kept so old menus are not lost.

alter table public.dinner_rounds drop constraint if exists dinner_rounds_vote_after_suggest;
alter table public.dinner_rounds
  add constraint dinner_rounds_vote_after_suggest check (vote_closes_at >= suggest_closes_at);

-- A round already in progress keeps its Pot and thumbs, and ends at its voting deadline.
update public.dinner_rounds
set status = 'suggesting',
    suggest_closes_at = vote_closes_at,
    suggestions_closed_at = null,
    voting_opened_at = coalesce(voting_opened_at, created_at)
where status in ('suggesting', 'voting', 'empty');

update public.dinner_rounds
set status = 'results'
where status = 'planning';
