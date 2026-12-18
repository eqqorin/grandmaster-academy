-- Moderator-only signals for manual review, never automatic penalties.
create view academy.rating_review with (security_invoker=true) as
with pairs as (
 select least(w,b) as player_a, greatest(w,b) as player_b,
 count(*) as meetings,
 count(*) filter(where cardinality(moves)<8 and reason='Resignation') as early_resignations,
 count(*) filter(where cardinality(moves)<2 and reason='Time') as abandoned_starts,
 sum(case when w<b then delta else -delta end) as net_change_a,
 max(stamp) as last_game
 from academy.games where rated and result in ('1-0','0-1','1/2-1/2')
 and stamp>=now()-interval '24 hours'
 group by 1,2
)
select a.handle as first_player,b.handle as second_player,p.meetings,p.early_resignations,
 p.abandoned_starts,p.net_change_a,p.last_game from pairs p
 join academy.players a on a.id=p.player_a join academy.players b on b.id=p.player_b
 where p.early_resignations>=3 or p.abandoned_starts>=3 or (p.meetings>=5 and abs(net_change_a)>=60);
revoke all on academy.rating_review from public,anon,authenticated;
