# Chow Hound

Household app for deciding meals, talking about them, voting, and remembering what was actually made. Recipe Keeper stays the source of full recipes. Chow Hound does not store recipe images.

Phase 1 is a React PWA. Cloudflare will host the built frontend later. Supabase is the database, auth, storage, and Edge Functions. Firebase is not used.

The main logo is `src/shared/Saucy Chow Hound Chef Logo.png`. The app badge is `src/shared/Saucy Chow Hound Chef Badge.png`, used for the favicon and PWA icons. Member screens keep the cream and terracotta theme. The admin login uses a pink and purple theme.

## What Phase 1 includes

- First-run setup for three accounts, then email and password sign-in
- Meal list with search, tags, and household favorites
- Member suggestions; admin accept or dismiss
- Admin-set vote open and close times, Yes / Maybe / No scoring, results after close
- Made it, with a history screen limited to the last 30 America/Chicago days
- Meal-only household messages
- Manual Recipe Keeper zip import on the public site
- Standard Web Push for vote open, reminder, results, and an admin test

## Required secrets

The app builds and shows a configuration screen until these frontend values exist:

| Name | Where |
|---|---|
| `VITE_SUPABASE_URL` | Frontend host / local `.env` |
| `VITE_SUPABASE_ANON_KEY` | Frontend host / local `.env` |
| `VITE_VAPID_PUBLIC_KEY` | Frontend, needed to enable notifications |

Edge Functions also need:

| Name | Where |
|---|---|
| `SUPABASE_URL` | Provided by Supabase |
| `SUPABASE_ANON_KEY` | Provided by Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase function secrets; never in the browser |
| `VAPID_PUBLIC_KEY` | Function secrets |
| `VAPID_PRIVATE_KEY` | Function secrets |
| `VAPID_SUBJECT` | Function secrets, for example `mailto:you@example.com` |
| `CRON_SECRET` | Optional extra bearer token for the minute vote job |

Do not commit `.env`, VAPID private keys, the service role key, or a Recipe Keeper zip.

## Local run

```bash
cp .env.example .env
# fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm test
npm run dev
```

Without those two frontend values, `npm run dev` still starts and explains which names are missing.

## Supabase project setup

1. Create a Supabase project. Do not use Firebase.
2. Run `supabase/migrations/20261226180000_phase1.sql` in the SQL editor.
3. Confirm the private `import-zips` bucket allows files of at least 64 MB so the 51 MB sample zip fits.
4. Deploy the Edge Functions in `supabase/functions`.
5. Schedule `vote-tick` every minute. Authorize it with the service role key or `CRON_SECRET`.
6. In Auth, keep email/password sign-in. Set refresh sessions so household sign-in can last 90 days and slide on use.
7. Turn on the backup method included in the project plan. Before calling Phase 1 done, restore once into a scratch project and confirm meals, history, and messages come back.

The browser uses the anon key and the user's session. Import, merge, account admin, vote open/close, and push send run in Edge Functions after the function checks the caller.

## Import notes

Admin uploads a Recipe Keeper zip. The importer reads `recipes.html`, matches re-imports on `recipeId`, and ignores image files. It rejects zip-slip paths. User-added meals stay separate rows with a null `source_id`.

## Tests

```bash
npm test
```

Phase 1 tests cover vote scoring, close rules, reminder timing from the admin-set close, import matching on `recipeId`, ignoring images, rejecting non-admin import, zip-slip rejection, and the 30-day history screen.
