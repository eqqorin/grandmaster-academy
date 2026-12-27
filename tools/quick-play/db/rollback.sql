-- Destructive removal, only after a backup and after all clients have been drained.
-- To roll back the UI alone, leave this schema in place.
begin;
drop function if exists gma_quick.finish_match(uuid,uuid,uuid,jsonb);
drop table gma_quick.history;
drop table gma_quick.active;
drop table gma_quick.guests;
drop schema gma_quick;
drop role gma_quick_service;
commit;
