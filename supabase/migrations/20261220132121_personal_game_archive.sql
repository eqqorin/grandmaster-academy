-- Private, read-only projection. The caller cannot supply a player ID.
create function public.academy_game_log(
 opponent_name text default '', pace text default '', outcome text default '',
 seat text default '', mode text default '', since_day date default null,
 before_time timestamptz default null, before_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:='u:'||auth.uid()::text;
 records jsonb;
 trends jsonb;
begin
 if public.academy_membership()->>'handle' is null then raise exception 'Sign in';end if;
 if char_length(opponent_name)>40 or pace not in ('','Bullet','Blitz','Rapid','Classical','Daily')
   or outcome not in ('','W','D','L') or seat not in ('','w','b') or mode not in ('','rated','casual')
   or (before_time is null)<>(before_id is null) then raise exception 'Invalid filters';end if;
 if not academy.consume('archive:'||actor,45,interval '1 minute') then return '{"error":"limit"}';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.stamp desc,x.id desc),'[]'::jsonb) into records
 from (
   select g.id,g.stamp,g.moves,g.result,g.reason,g.rated,g.seconds,g.inc,
      academy.clock_pool(g.seconds,g.inc) as pool, p.handle as opponent,
      case when g.w=actor then 'w' else 'b' end as side,
      case when g.rated then case when g.w=actor then g.delta else -g.delta end end as change
   from academy.games g left join academy.players p on p.id=case when g.w=actor then g.b else g.w end
   where actor in(g.w,g.b) and g.result in('1-0','0-1','1/2-1/2')
     and (opponent_name='' or strpos(lower(p.handle),lower(opponent_name))>0)
     and (pace='' or pace=academy.clock_pool(g.seconds,g.inc))
     and (seat='' or (seat='w')=(g.w=actor))
     and (mode='' or (mode='rated')=g.rated)
     and (outcome='' or outcome=case when g.result='1/2-1/2' then 'D' when (g.result='1-0')=(g.w=actor) then 'W' else 'L' end)
     and (since_day is null or g.stamp >= (since_day::timestamp at time zone 'UTC'))
     and (before_time is null or (g.stamp,g.id)<(before_time,before_id))
   order by g.stamp desc,g.id desc limit 41
 ) x;
 -- Reconstruct the closing rating using subsequent server-recorded changes.
 if before_time is null then
   select coalesce(jsonb_object_agg(c.pool,jsonb_build_object('rating',c.rating,'games',c.played,
     'points',coalesce(h.points,'[]'::jsonb))),'{}'::jsonb) into trends
   from academy.clock_ratings c
   cross join lateral (
     select jsonb_agg(jsonb_build_object('stamp',a.stamp,'rating',a.closing,'delta',a.change)
       order by a.stamp,a.id) points
     from (
       select t.*,c.rating-coalesce(sum(t.change) over (order by t.stamp desc,t.id desc
          rows between unbounded preceding and 1 preceding),0) closing
       from (
         select g.id,g.stamp,case when g.w=actor then g.delta else -g.delta end as change
         from academy.games g where actor in (g.w,g.b) and g.rated and g.result in('1-0','0-1','1/2-1/2')
           and academy.clock_pool(g.seconds,g.inc)=c.pool
         order by g.stamp desc,g.id desc limit 40
       ) t
     ) a
   ) h where c.player=actor;
 end if;
 return jsonb_build_object('games',records-40,'more',jsonb_array_length(records)>40,'trends',trends);
end $$;
revoke all on function public.academy_game_log(text,text,text,text,text,date,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.academy_game_log(text,text,text,text,text,date,timestamptz,uuid) to authenticated;
