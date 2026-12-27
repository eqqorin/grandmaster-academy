-- After reverting clients. Only disposable audience leases are discarded.
do $rollback$ begin
drop function if exists public.academy_spectate336(text);
drop table if exists academy.audience336;
drop index if exists academy.match336_open;
end $rollback$;
