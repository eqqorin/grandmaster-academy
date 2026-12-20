select cron.schedule('academy-contact-cleanup','17 * * * *','select academy.clean_contact()');
