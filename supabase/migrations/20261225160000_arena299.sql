-- Additive Glicko-2 ledger. Never rewrite old games, Elo or progress.
set local lock_timeout = '3s';
create table academy.skill299 (
 player text, pool text, r float8 not null, rd float8 not null default 350,
 sigma float8 not null default 0.06, games int not null default 0,
 primary key(player,pool),
 foreign key(player,pool) references academy.clock_ratings(player,pool) on delete cascade on update cascade,
 check (rd>0 and rd<=350 and sigma>0)
);
create table academy.skill_events299 (
 game uuid references academy.games(id) on delete cascade,
 player text, pool text, prior float8 not null, r float8 not null, rd float8 not null, sigma float8 not null,
 primary key(game,player), foreign key(player,pool) references academy.skill299(player,pool) on delete cascade on update cascade
);
create index skill_events299_player on academy.skill_events299(player,pool);
alter table academy.skill299 enable row level security;
alter table academy.skill_events299 enable row level security;
revoke all on academy.skill299,academy.skill_events299 from public,anon,authenticated;

-- One period per game. Inputs for both players are read before either update.
create function academy.period299(pr float8, deviation float8, vol float8, opponents float8[], deviations float8[], scores float8[])
returns table(r float8,rd float8,sigma float8) language plpgsql immutable strict set search_path='' as $$
declare
 scale constant float8:=173.7178; phi float8:=deviation/scale;
 tau constant float8:=0.5; a float8:=ln(vol*vol);
 g float8; e float8; total float8:=0; info float8:=0; v float8; d float8; b float8;
 lo float8:=a; hi float8; x float8; t float8; f float8; z float8;
begin
 for i in 1..cardinality(scores) loop
   g:=1/sqrt(1+3*(deviations[i]/scale)^2/pi()^2);
   e:=1/(1+exp(-g*(pr-opponents[i])/scale));
   total:=total+g*(scores[i]-e);
   info:=info+g*g*e*(1-e);
 end loop;
 if info<=0 then raise exception 'Empty period'; end if;
 v:=1/info; d:=(v*total)^2; b:=phi^2+v;
 -- Bracket the volatility root independently of the sign of f(a).
 lo:=a-1; hi:=a+1;
 for i in 1..32 loop
   t:=exp(hi);
   exit when t*(d-b-t)/(2*(b+t)^2)-(hi-a)/tau^2<=0;
   hi:=hi+1;
 end loop;
 for i in 1..60 loop
   x:=(lo+hi)/2; t:=exp(x); f:=t*(d-b-t)/(2*(b+t)^2)-(x-a)/tau^2;
   if f>0 then lo:=x; else hi:=x; end if;
 end loop;
 sigma:=exp((lo+hi)/4); z:=1/sqrt(1/(phi^2+sigma^2)+info);
 r:=pr+scale*z*z*total; rd:=least(350,scale*z);
 return next;
end $$;

create function academy.seed299() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into academy.skill299(player,pool,r) values(new.player,new.pool,new.rating) on conflict do nothing;
 return new;
end $$;
create trigger seed299 after insert on academy.clock_ratings for each row execute function academy.seed299();
insert into academy.skill299(player,pool,r) select player,pool,rating from academy.clock_ratings on conflict do nothing;

create function academy.settle299() returns trigger language plpgsql security definer set search_path='' as $$
declare
 cat text:=academy.clock_pool(new.seconds,new.inc);
 p academy.skill299; opponent academy.skill299; next_rating record; score float8;
begin
 perform 1 from academy.skill299 where pool=cat and player in (new.w,new.b) order by player for update;
 if exists(select 1 from academy.skill_events299 where game=new.id) then return new; end if;
 for p in select * from academy.skill299 where pool=cat and player in (new.w,new.b) loop
   select * into strict opponent from academy.skill299 where pool=cat and player=case when p.player=new.w then new.b else new.w end;
   score:=case when new.result='1/2-1/2' then 0.5 when (new.result='1-0')=(new.w=p.player) then 1 else 0 end;
   select * into strict next_rating from academy.period299(p.r,p.rd,p.sigma,array[opponent.r],array[opponent.rd],array[score]);
   insert into academy.skill_events299 values(new.id,p.player,cat,p.r,next_rating.r,next_rating.rd,next_rating.sigma);
 end loop;
 update academy.skill299 s set r=h.r,rd=h.rd,sigma=h.sigma,games=s.games+1
 from academy.skill_events299 h where h.game=new.id and s.player=h.player and s.pool=h.pool;
 return new;
end $$;
create trigger settle299 after update of result on academy.games for each row
 when(old.result is null and new.rated and new.b is not null and new.result in ('1-0','0-1','1/2-1/2'))
 execute function academy.settle299();

create function public.academy_skill299(match_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('rating',round(r),'change',round(r)-round(prior),'rd',round(rd),'pool',pool)
 from academy.skill_events299 where game=match_id and player='u:'||auth.uid()::text
$$;
revoke all on function academy.period299(float8,float8,float8,float8[],float8[],float8[]),academy.seed299(),academy.settle299(),public.academy_skill299(uuid) from public,anon,authenticated;
grant execute on function public.academy_skill299(uuid) to authenticated;

-- Keep the Academy's existing 12-second expansion, casual and daily protections.
do $patch$
declare src text:=pg_get_functiondef('academy.queue_choice94(text,integer,integer,boolean,uuid)'::regprocedure);
begin
 if strpos(src,'abs(a.rating-b.rating)<=200')=0 then raise exception 'Queue definition changed'; end if;
 execute replace(src,'abs(a.rating-b.rating)<=200','abs(a.rating-b.rating)<=150');
end $patch$;

do $build$
declare fn regprocedure:=to_regprocedure('public.academy_vitals282(text,jsonb)'); src text;
begin
 if fn is not null then
   src:=pg_get_functiondef(fn);
   if strpos(src,'''292'',''293'')')=0 then raise exception 'Performance schema changed'; end if;
   execute replace(src,'''292'',''293'')','''292'',''293'',''299'')');
 end if;
end $build$;
