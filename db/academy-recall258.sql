create table gm.concepts258(
 id smallint primary key, theme text not null, tier smallint not null check(tier between 0 and 2),
 prompt text not null, options text[] not null, solution smallint not null check(solution in(1,2)), explanation text not null
);
alter table gm.concepts258 enable row level security;
revoke all on gm.concepts258 from public,anon,authenticated;
insert into gm.concepts258 values
(1,'Prevent checkmate',0,'Your king is boxed in by its own pawns. An enemy rook threatens to mate on the back rank. What must an escape square be?',array['Empty, even if an enemy bishop covers it','Empty and safe from every enemy attack'],2,'Trace enemy diagonals before pushing a pawn for air. A square under attack cannot save the king.'),
(2,'Prevent checkmate',1,'A knight checks your king. Your king has no legal move. Which defense is left?',array['Capture the knight legally','Interpose a bishop on the knight’s path'],1,'A knight jumps. Check whether the capturing piece is pinned before relying on it.'),
(3,'Prevent checkmate',2,'A bishop uncovers a rook and both pieces now give check. What must your reply do?',array['Move the king to safety','Block the rook with a pawn'],1,'Double check requires a king move. Include legal king captures when counting escapes.'),
(4,'Missed checkmate',0,'A queen checks from a square next to the king. Which defense can you rule out immediately?',array['Blocking the check','Capturing the queen'],1,'There is no square between adjacent pieces. Test king escapes and captures by every defender.'),
(5,'Missed checkmate',1,'Your opponent has no legal move. Their king is safe. What is the result?',array['Stalemate','Checkmate'],1,'Confirm check before celebrating a finish. Keep a spare legal reply if you need another move.'),
(6,'Missed checkmate',2,'A bishop is pinned to its king by your rook. Can your king step onto a square that bishop attacks?',array['Yes, because the bishop cannot legally move','No, the square is still attacked'],2,'A pinned piece still attacks squares for king safety. Include it when testing a king approach.'),
(7,'Knight fork',0,'A white knight lands on f7. Which two squares does it attack?',array['e8 and g8','d8 and h8'],2,'From f7, count two files sideways and one rank up. Check whether the knight survives the reply.'),
(8,'Knight fork',1,'A black king stands on g8 and a rook on a8. Can a single knight attack both right now?',array['Yes, from d6','No, they are too far apart'],2,'A knight reaches at most two files in either direction. Six files separate these targets.'),
(9,'Knight fork',2,'A knight on e5 checks a king on g6 and attacks a queen on c6. What can refute the fork immediately?',array['A legal pawn capture of the knight','A rook blocking the knight check'],1,'For example, a black pawn on d6 can take a white knight on e5 if the move leaves its king safe.'),
(10,'Promotion',0,'White has a pawn on c7 and c8 is empty. How many more pawn moves does promotion take?',array['One','Two'],1,'The pawn becomes a queen, rook, bishop or knight as part of the move to c8.'),
(11,'Promotion',1,'White promotes on e8. Which new piece checks a black king on f6 from e8?',array['Knight','Queen'],1,'The king is one file and two ranks away. Look for a checking underpromotion before choosing a queen.'),
(12,'Promotion',2,'White has king c6 and pawn c7. Black has only king a7. White moves. Which promotion avoids immediate stalemate?',array['c8=R','c8=Q'],1,'The queen covers a6, a8 and b8 while the king protects b6 and b7. A rook leaves a6 available.'),
(13,'Find the capture',0,'A rook takes an unprotected pawn. Which reply should you calculate before calling it free?',array['Only moves that retake on that square','The opponent’s forcing moves, including checks'],2,'A check can win time to trap the rook. Look at what the rook stopped defending.'),
(14,'Find the capture',1,'Your rook attacks a queen and a second rook stands behind it on the same open file. What is the idea if the queen retreats off that file?',array['Assume the retreat ends the tactic','Capture the rook behind it if safe'],2,'A skewer removes the front target. Recheck whether the rear target is protected before taking.'),
(15,'Find the capture',2,'Your knight attacks a rook. The opponent checks your king before moving the rook. What do you calculate first?',array['The original knight capture regardless of check','Legal check evasions and the resulting threats'],2,'An intermediate check can change the move order. Recalculate the capture once the check is resolved.'),
(16,'Find a forcing check',0,'Which move forces a legal response to an attack on the king?',array['A check','A threat against the queen'],1,'A queen threat can be ignored for a stronger threat. A check must be answered immediately.'),
(17,'Find a forcing check',1,'You see a checking sacrifice. Which line should determine whether it works?',array['The strongest legal defense','The reply that makes your combination work'],1,'List king moves, captures and blocks. Test any refusal of the sacrifice too.'),
(18,'Find a forcing check',2,'A rook checks along an open file from five squares away. The king cannot flee or capture it. What defense still needs testing besides another piece taking the rook?',array['Interposing a defender','Counterchecking while leaving the king attacked'],1,'Trace every empty square between rook and king. A blocking move can also create a counterthreat.'),
(19,'Endgame technique',0,'Queens are gone and neither side has a mating threat. Which piece often gains value by moving toward the center?',array['The king','A rook locked behind its own pawns'],1,'The king can support a passed pawn and attack weaknesses. Check for tactics before bringing it out.'),
(20,'Endgame technique',1,'Your rook can safely support a passed pawn from behind or sit directly in its path. Which placement usually gives the pawn more room?',array['In front of the pawn','Behind the pawn'],2,'A rook behind the pawn gains space as the pawn advances. Calculate checks before applying the rule.'),
(21,'Endgame technique',2,'Kings stand on e4 and e6 with no other pieces. White to move. Who holds direct opposition?',array['White','Black'],2,'One square separates the kings and White must give way. In a pawn ending, check for reserve pawn moves.'),
(22,'Improve the position',0,'No immediate tactic is available. How do you choose a useful candidate move?',array['Move your most active piece again by default','Find your least active piece and a safe route'],2,'Name the destination and the job it gives the piece. Check the opponent’s threats before starting.'),
(23,'Improve the position',1,'Your bishop pins a knight to its king. What is a practical way to exploit the pin?',array['Add a safe second attack on the knight','Assume the knight no longer guards any squares'],1,'Pressure the pinned piece while checking whether the opponent can break the pin with tempo.'),
(24,'Improve the position',2,'Your opponent wants a pawn break that frees a trapped bishop. What should you compare with your own attack?',array['Preventing the break or making it unfavorable','Only moves on the other wing'],1,'Ask what changes after the break. Compare stopping it with using the time to create a stronger threat.');
create table gm.recall258(
 pupil uuid references auth.users(id) on delete cascade,
 card smallint references gm.concepts258(id),
 tries int not null, hits int not null, streak int not null,
 due timestamptz not null, answered timestamptz not null,
 primary key(pupil,card), check(hits between 0 and tries and streak between 0 and hits)
);
alter table gm.recall258 enable row level security;
revoke all on gm.recall258 from public,anon,authenticated;
grant select,insert,update,delete on gm.recall258 to authenticated;
create policy record_management on gm.recall258 for all to authenticated
 using ((select gma_access.record_admin())) with check ((select gma_access.record_admin()));
create policy record_visibility on gm.recall258 for select to authenticated
 using (pupil in (select gma_access.readable_pupils()));

-- Select overdue reviews first, then use review evidence, smoothed accuracy and rating.
create function public.academy_recall258(focus text default '',rating int default 800,card_id int default null,choice int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); c gm.concepts258; r gm.recall258; correct boolean;
 tier_target int; waiting timestamptz; gap int; mastered int;
begin
 if me is null or not gma_access.valid_user() then raise exception 'Sign in again'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,258));
 if card_id is not null then
  select * into c from gm.concepts258 where id=card_id;
  if not found or choice is null or choice not in (1,2) then raise exception 'Invalid response'; end if;
  select * into r from gm.recall258 where pupil=me and card=card_id;
  if found and r.due>now() then return jsonb_build_object('already',true,'due',r.due); end if;
  correct:=choice=c.solution;
  gap:=case when not correct then 1 when coalesce(r.streak,0)=0 then 2 when r.streak=1 then 5 when r.streak=2 then 12 else 30 end;
  insert into gm.recall258 values(me,c.id,1,correct::int,correct::int,now()+make_interval(days=>gap),now())
   on conflict(pupil,card) do update set tries=recall258.tries+1,hits=recall258.hits+excluded.hits,
    streak=case when correct then recall258.streak+1 else 0 end,due=excluded.due,answered=now()
   returning * into r;
  return jsonb_build_object('correct',correct,'answer',c.options[c.solution],'why',c.explanation,'days',gap,'hits',r.hits,'tries',r.tries);
 end if;
 tier_target:=case when rating>=1600 then 2 when rating>=900 then 1 else 0 end;
 select count(*) filter(where streak>=2),min(due) into mastered,waiting from gm.recall258 where pupil=me;
 select q.* into c from gm.concepts258 q
 left join gm.recall258 m on m.card=q.id and m.pupil=me
 left join (select d.theme,sum(hits) h,sum(tries) n from gm.recall258 x join gm.concepts258 d on x.card=d.id where x.pupil=me group by d.theme) stats on stats.theme=q.theme
 where m.due is null or m.due<=now()
 order by m.due asc nulls last,(q.theme=coalesce(focus,'')) desc,
 abs(q.tier-case when stats.n>=2 and (stats.h+1.0)/(stats.n+2)<0.5 then greatest(0,tier_target-1)
 when stats.n>=2 and (stats.h+1.0)/(stats.n+2)>=0.7 then least(2,tier_target+1) else tier_target end),
 (coalesce(stats.h,0)+1.0)/(coalesce(stats.n,0)+2),q.id limit 1;
 if not found then return jsonb_build_object('next',waiting,'retained',mastered); end if;
 return jsonb_build_object('id',c.id,'theme',c.theme,'prompt',c.prompt,'options',c.options,'tier',c.tier,'retained',mastered,
 'review',exists(select from gm.recall258 where pupil=me and card=c.id));
end $$;
revoke all on function public.academy_recall258(text,int,int,int) from public,anon;
grant execute on function public.academy_recall258(text,int,int,int) to authenticated;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); t jsonb; k int;
begin
 begin
  insert into auth.users(id,email_confirmed_at,is_anonymous) values(a,now(),false),(b,now(),false);
  insert into auth.sessions(id,user_id) values(a,a),(b,b);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',a,'aal','aal1')::text,true);
  set local role authenticated;
  t:=public.academy_recall258('Knight fork',1800);
  if t->>'id'<>'9' or t?'solution' then raise exception 'Selection failed %',t; end if;
  t:=public.academy_recall258('',800,9,1);
  if t->>'days'<>'2' or t->>'correct'<>'true' then raise exception 'Scoring failed %',t; end if;
  if public.academy_recall258('',800,9,2)->>'already'<>'true' then raise exception 'Duplicate'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'session_id',b,'aal','aal1')::text,true);
  if exists(select from gm.recall258 where pupil=a) then raise exception 'Cross account'; end if;
  if public.academy_recall258('',800,9,2)->>'days'<>'1' then raise exception 'Miss'; end if;
  reset role;
  update gm.recall258 set due=now()-interval '1 day' where pupil=b;
  if public.academy_recall258('Promotion',800)->>'id'<>'9' then raise exception 'Overdue'; end if;
  raise exception using errcode='Z0258',message='discard tests';
 exception when sqlstate 'Z0258' then null;
 end;
 if exists(select from auth.users where id in (a,b)) then raise exception 'Cleanup'; end if;
end $test$;