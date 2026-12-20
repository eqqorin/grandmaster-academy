create extension if not exists pg_cron;
select cron.schedule('academy-daily-flags','* * * * *','select academy.expire_daily()');
