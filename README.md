# Chow Hound

Household app for deciding meals, talking about them, voting, and remembering what was actually made. Recipe Keeper stays the source of full recipes. Chow Hound does not store recipe images.

Phase 1 is a React PWA. Cloudflare will host the built frontend later. Supabase is the database, auth, storage, and Edge Functions. Firebase is not used.

The main logo is `src/shared/Saucy Chow Hound Chef Logo.png`. The app badge is `src/shared/Saucy Chow Hound Chef Badge.png`, used for the favicon and PWA icons. Member screens keep the cream and terracotta theme. The admin login uses a pink and purple theme.

## What the app includes

- First-run setup for three accounts, then email and password sign-in
- A dinner round on Home: the admin picks an end date and time and starts the round. Until then everyone, the admin included, adds meals to the Pot and gives thumbs up or down. The admin can close the Pot early, change the end time, or reopen it. Until a new round starts, the admin can also reopen the newest shared list, which goes back to voting with the meals and votes it still has. After it closes, the admin removes the meals they do not want to make and shares the rest. Meals are not assigned to days. A meal that is not in the recipes can be typed in with an optional note, such as a cookbook or website. It is saved to the recipes, with its note, only if it is on the shared list. The shared list stays on Home until the next one is shared. The admin can print it, with its notes, until a new round starts. The printed meal list is dated the day voting closed. The admin can also print one ingredient list for all of its meals, alone or together with the meal list, with matching ingredients added together, in alphabetical order. Meals with no saved ingredients are named on that page. Old Suggest, Vote, Results, Plan, Menu, Recipes, and meal-detail addresses open Home.
- Recipe browsing on Home with search and paging. A recipe name opens a closable window with ingredients, directions, the rest of the meal detail, and Made it. Every recipe has an Add button that puts it in the Pot. It is turned off when no round is open. Household favorite stays a label. Admin is where a household favorite is marked.
- Made it, with a history screen limited to the last 30 America/Chicago days
- Meal-only household messages
- Manual Recipe Keeper zip import on the public site
- Standard Web Push for round started, voting reminder, Pot closed (admin), meals chosen, and an admin test
- The app still works with notifications off

## Required secrets

The app builds and shows a configuration screen until the frontend URL and public key exist. Do not paste keys into chat, issues, or git.

| Name | Where |
|---|---|
| `VITE_SUPABASE_URL` | Frontend host / local `.env`. Project URL from Settings → API Keys. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend host / local `.env`. Publishable key (`sb_publishable_...`). |
| `VITE_SUPABASE_ANON_KEY` | Frontend fallback if the project still uses the legacy anon key. |
| `VITE_VAPID_PUBLIC_KEY` | Frontend, needed to enable notifications |

Edge Functions also need:

| Name | Where |
|---|---|
| `SUPABASE_URL` | Injected by Supabase |
| `SUPABASE_PUBLISHABLE_KEYS` | Injected by Supabase |
| `SUPABASE_SECRET_KEYS` | Injected by Supabase; never in the browser |
| `SUPABASE_ANON_KEY` | Legacy fallback, injected when the project still has that key |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy fallback, injected when the project still has that key |
| `VAPID_PUBLIC_KEY` | Function secrets |
| `VAPID_PRIVATE_KEY` | Function secrets |
| `VAPID_SUBJECT` | Function secrets, for example `mailto:you@example.com` |
| `CRON_SECRET` | Optional extra bearer token for the minute vote job |

Do not commit `.env`, VAPID private keys, a secret key, the service role key, or a Recipe Keeper zip.

## Local run

```bash
cp .env.example .env
# fill VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
# or VITE_SUPABASE_ANON_KEY if that is the public key the dashboard shows
npm install
npm test
npm run dev
```

Without those frontend values, `npm run dev` still starts and explains which names are missing.

## Supabase project setup

Do these in the dashboard. Keep keys on your machine. Do not paste them into chat.

1. Open the existing project named `chow-hound`. Do not use Firebase.
2. In the SQL editor, run `supabase/migrations/20261226180000_phase1.sql`, then `supabase/migrations/20261226210000_connect.sql`, then `supabase/migrations/20261227120000_dinner_round.sql`, then `supabase/migrations/20261227180000_round_followup.sql`, then `supabase/migrations/20261227190000_open_published_menus.sql`, then `supabase/migrations/20261228170000_pot_rounds.sql`, then `supabase/migrations/20261228190000_free_form_meals.sql`.
3. Confirm Storage has a private `import-zips` bucket that allows files of at least 64 MB so the 51 MB sample zip fits.
4. Authentication → Providers: keep Email enabled. Turn off public sign-ups. First-run setup and the admin login create accounts through Edge Functions.
5. Authentication → Sessions: leave JWT expiry at the default of about 1 hour. The app refreshes the session on use. If the plan offers an inactivity timeout, 90 days matches the household sliding sign-in.
6. Deploy the Edge Functions (commands below).
7. Edge Functions → Secrets: set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. Add `CRON_SECRET` only if the minute job will use that token.
8. Enable `pg_cron` and `pg_net` if they are not already on. Store the project URL and a secret key in Vault as `project_url` and `secret_key`, then run `supabase/cron-vote-tick.sql`.
9. Turn on the backup method included in the project plan. Before calling Phase 1 done, restore once into a scratch project and confirm meals, history, and messages come back.

The browser uses the public key and the user's session. Import, merge, account admin, vote open/close, and push send run in Edge Functions after the function checks the caller.

## Deploy Edge Functions

Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then from the repo root:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy
```

`YOUR_PROJECT_REF` is the subdomain in the project URL, not a key. Deploy all ten functions: `admin-accounts`, `bootstrap`, `dinner-round`, `import-confirm`, `import-preview`, `merge-meals`, `push-test`, `setup-status`, `vote-admin`, and `vote-tick`.

`vote-tick`, `setup-status`, and `bootstrap` set `verify_jwt = false` in `supabase/config.toml`. The other functions require a signed-in user JWT. `vote-tick` still rejects callers that do not send the secret key, the legacy service role key, or `CRON_SECRET`.

Shared vote and import code used by functions lives under `supabase/functions/_shared` so a deploy does not depend on files outside that folder. The function copy of `readZip.ts` imports `npm:fflate@0.8.2` directly, because `supabase functions deploy` does not load a shared `deno.json` for each function. Keep the other copies in sync with `src/shared`.

## Import notes

Admin uploads a Recipe Keeper zip. The importer reads `recipes.html`, including Zip64 size headers, matches re-imports on `recipeId`, and ignores image files. Every recipe with a `recipeId` and name is imported. Recipes with no categories import with no tags. Categories become tags. Favorite and rating are kept. Notes, nutrition, and images are skipped. It rejects zip-slip paths. User-added meals stay separate rows with a null `source_id`.

## Tests

```bash
npm test
```

Tests cover thumbs scoring, the single end time, closing and reopening the Pot, who can remove a meal, meals typed by hand, reminder timing, blank or invalid end times, clearing a round, when the list can be printed, combining ingredients, redirecting old round routes to Home, paged reads that do not stop at one page, import matching on `recipeId`, importing recipes that have no categories, ignoring images, rejecting non-admin import, zip-slip rejection, the 30-day history screen, frontend public-key names, and the function copies of shared modules.
