-- Extend the existing result projections only. Keep the server-verified actor,
-- participant filter, private IDs and public matchmaking filter unchanged.
do $history$
declare
  src text;
  marker text;
begin
  src := pg_get_functiondef('public.academy_play(text,text,jsonb)'::regprocedure);
  marker := $old$select id,result,reason,stamp,w=actor as white,rated from academy.games where actor in (w,b) and result in ('1-0','0-1','1/2-1/2') order by stamp desc limit 20$old$;
  if position(marker in src)=0 then raise exception 'Unexpected participant history definition'; end if;
  execute replace(src, marker, $new$
    select h.id,h.result,h.reason,h.stamp,h.w=actor as white,h.rated,h.seconds,h.inc,
           p.handle as opponent,pr.code as "opponentCode"
    from (select a.id,a.w,a.b,a.result,a.reason,a.stamp,a.rated,a.seconds,a.inc
          from academy.games a
          where actor in (a.w,a.b) and a.result in ('1-0','0-1','1/2-1/2')
          order by a.stamp desc,a.id desc limit 20) h
    left join academy.players p on p.id=case when h.w=actor then h.b else h.w end
    left join academy.player_regions pr on p.id='u:'||pr.user_id::text
    order by h.stamp desc,h.id desc$new$);
  src := pg_get_functiondef('public.academy_players(text,text,integer,text)'::regprocedure);
  marker := $old$'date',(a.stamp at time zone 'UTC')::date,$old$;
  if position(marker in src)=0 then raise exception 'Unexpected public game history definition'; end if;
  execute replace(src, marker, marker || $new$'stamp',a.stamp,$new$);
end $history$;
revoke all on function public.academy_play(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_play(text,text,jsonb) to service_role;
revoke all on function public.academy_players(text,text,integer,text) from public,anon,authenticated;
grant execute on function public.academy_players(text,text,integer,text) to anon,authenticated;
