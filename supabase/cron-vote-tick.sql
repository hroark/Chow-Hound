-- Schedule vote-tick every minute. Run this in the SQL editor AFTER:
-- 1. vote-tick is deployed
-- 2. Vault holds the project URL and a secret key (never paste those values into chat or git)
--
-- Create the vault secrets in the dashboard or with:
--   select vault.create_secret('https://YOUR_PROJECT_REF.supabase.co', 'project_url');
--   select vault.create_secret('YOUR_SECRET_KEY', 'secret_key');
--
-- Then run the schedule below. Do not put the real URL or key in this file.

select cron.schedule(
  'chow-hound-vote-tick',
  '* * * * *',
  $$
  select
    net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
        || '/functions/v1/vote-tick',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'secret_key')
      ),
      body := '{}'::jsonb
    ) as request_id;
  $$
);
