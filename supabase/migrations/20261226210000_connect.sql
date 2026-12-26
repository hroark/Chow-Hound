-- Grants and function execute rights for a hosted Chow Hound project.
-- Safe to run after 20261226180000_phase1.sql. Does not insert secrets.

grant usage on schema public to anon, authenticated, service_role;

revoke all on all tables in schema public from anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.meals to authenticated;
grant select, insert, update, delete on table public.tags to authenticated;
grant select, insert, update, delete on table public.meal_tags to authenticated;
grant select, insert, update on table public.meal_suggestions to authenticated;
grant select, insert, delete on table public.meal_messages to authenticated;
grant select on table public.vote_sessions to authenticated;
grant select on table public.vote_candidates to authenticated;
grant select, insert, update on table public.votes to authenticated;
grant select, insert, update, delete on table public.meal_history to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select on table public.notification_log to authenticated;
grant select on table public.import_previews to authenticated;
grant select on table public.import_runs to authenticated;
grant select on table public.settings to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke execute on function public.is_active_user() from public;
revoke execute on function public.is_admin() from public;
revoke execute on function public.setup_needed() from public;
revoke execute on function public.chicago_today() from public;
revoke execute on function public.vote_progress(uuid) from public;
revoke execute on function public.session_is_closed(uuid) from public;

grant execute on function public.setup_needed() to anon, authenticated;
grant execute on function public.vote_progress(uuid) to authenticated;
grant execute on function public.chicago_today() to authenticated;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.session_is_closed(uuid) to authenticated;
