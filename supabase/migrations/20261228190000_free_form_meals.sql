-- Meals typed by hand, with an optional note such as a cookbook or website.
-- They have no round_dinner_dishes row until the admin shares the list, when they are saved to meals.
-- The note is saved as meals.source_text. Apply before deploying the matching dinner-round function.

alter table public.round_dinners add column if not exists note text;
