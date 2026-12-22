-- Run after deployment and a successful isolated end-to-end scan.
select cron.schedule('academy-fair-worker129','* * * * *','select academy.fair_tick129()');
