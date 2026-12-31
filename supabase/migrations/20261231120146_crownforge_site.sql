-- Apply with the matching worker in one migration transaction. Preserve
-- completed comparisons and support tickets with their original provenance.
begin;
set local lock_timeout='3s';
lock table academy.fair_queue129 in access exclusive mode;
alter table academy.fair_checks126 drop constraint fair_checks126_check1,
  add constraint fair_checks126_check1 check (engine_version is null or
    (engine_version in ('stockfish-19.0.2-lite-single','crownforge-v1-d4') and scanned_at is not null));
alter table public.support_tickets drop constraint support_tickets_category_check,
  add constraint support_tickets_category_check check (category in
    ('Bug Report','Stockfish / Board Issue','Crownforge / Board Issue','Account Help','General Feedback'));

-- No partial comparison may mix two engines. Keep exhausted jobs exhausted.
update academy.fair_queue129 set game_version=null,selected_plies=null,counts='{}',
  total=null,done=0,claimed=false,ticket=null,ready_at=now(),
  attempt=case when attempt>=6 and ready_at<=now() then attempt else 0 end
  where ticket is not null or claimed or done<>0 or total is not null or counts<>'{}'::jsonb
     or selected_plies is not null or game_version is not null;

-- Replace only known literals in the existing routines, retaining any later
-- fixes, search paths, permissions and authorization checks. Abort on drift.
do $migration$
declare
  target regprocedure;
  definition text;
  previous constant text := '''stockfish-19.0.2-lite-single''';
  old_depth constant text := '->''depth'' is distinct from ''9''::jsonb';
begin
  foreach target in array array[
    'academy.fair126(text,jsonb)'::regprocedure,
    'academy.fair_dashboard126(text,integer)'::regprocedure,
    'public.fair_worker129(uuid,jsonb,text)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if position(previous in definition)=0 then
      raise exception 'Unexpected scanner version in %',target;
    end if;
    if target <> 'academy.fair_dashboard126(text,integer)'::regprocedure then
      if position(old_depth in definition)=0 then
        raise exception 'Unexpected depth guard in %',target;
      end if;
      definition := replace(definition,old_depth,'->''depth'' is distinct from ''4''::jsonb');
    end if;
    execute replace(definition,previous,'''crownforge-v1-d4''');
  end loop;
end
$migration$;
commit;
