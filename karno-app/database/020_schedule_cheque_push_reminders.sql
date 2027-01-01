select cron.unschedule(jobid) from cron.job where jobname = 'karno-cheque-push-daily';

select cron.schedule(
  'karno-cheque-push-daily',
  '30 4 * * *',
  $job$
    select net.http_post(
      url := 'https://sznfcxyjlswqtgqrsuyi.supabase.co/functions/v1/send-cheque-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_axn13d0neH_qN8PEHzFP9A_UwplpW6h',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    ) as request_id;
  $job$
);