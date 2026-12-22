-- Isolated reviewer access. Only the operator can mint or revoke a pass.
-- Hash the UTF-8 text of 32 random bytes encoded as lowercase hex.
-- Deleting that hash revokes future requests. No user or session is created.
create table academy.reviewer_pass134 (
  pass_hash bytea primary key check (octet_length(pass_hash) = 32),
  expires_at timestamptz not null check (isfinite(expires_at))
);
alter table academy.reviewer_pass134 enable row level security;
revoke all on academy.reviewer_pass134 from public, anon, authenticated, service_role;

-- Keep this RPC volatile so PostgREST rejects GET. Passes belong in POST
-- bodies only. No operational game, player or messaging tables are in scope.
create function public.academy_reviewer134(pass text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $fn$
declare
  deadline timestamptz;
  observed timestamptz;
begin
  perform pg_catalog.set_config('response.headers', '[{"Cache-Control":"private, no-store"}]', true);
  if pass is null or octet_length(pass) <> 64 or pass collate "C" !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  select expires_at into deadline from academy.reviewer_pass134
  where pass_hash = pg_catalog.sha256(pg_catalog.convert_to(pass, 'UTF8'));
  observed := clock_timestamp();
  if deadline is null or deadline <= observed then
    return null;
  end if;

  -- Annotated teaching games from demo/academy-samples.pgn, with fictional opponents.
  return jsonb_build_object(
    'name', 'ChessDir Reviewer',
    'expires_at', deadline,
    'server_time', observed,
    'games', jsonb_build_array(
      jsonb_build_object('pgn', $pgn$[Event "Grandmaster Academy - The attack on f7"]
[Site "https://gmacademy.app/demo/"]
[Date "????.??.??"]
[Round "1"]
[White "ChessDir Reviewer"]
[Black "Cedar Knight"]
[Result "1-0"]
[Annotator "Grandmaster Academy"]
[PlyCount "7"]
[Termination "normal"]

{Follow White's bishop and queen. They can both reach the same vulnerable
pawn.}
1. e4 {Moving the e-pawn opens a path for the bishop on f1 and the queen on
d1.}
1... c5 {Black chooses the Sicilian Defense. The pawn on c5 controls d4.}
2. Bc4 {From c4 the bishop looks straight at f7. Only the king guards that
pawn.}
2... Nc6 {The knight supports a future advance in the center. Watch the
diagonal from c4 to f7.}
3. Qh5 {White attacks f7 twice. Black could block the queen's path with
3...g6.}
3... Nf6 {Black attacks the queen, but White has a stronger threat. Which
square can the queen reach with help from the bishop?}
4. Qxf7# {The bishop on c4 protects the queen on f7. The king has no escape.
White could also have played Bxf7#, with the queen protecting the bishop.}
1-0$pgn$),
      jsonb_build_object('pgn', $pgn$[Event "Grandmaster Academy - A smothered king"]
[Site "https://gmacademy.app/demo/"]
[Date "????.??.??"]
[Round "2"]
[White "ChessDir Reviewer"]
[Black "Amber Rook"]
[Result "0-1"]
[Annotator "Grandmaster Academy"]
[PlyCount "14"]
[Termination "normal"]

{Watch how White's own pieces end up blocking every escape square for the
king.}
1. Nf3 {The knight on f3 controls e5 and d4. It also clears one square for
castling.}
1... Nc6 {Black develops a knight, ready to defend a pawn on e5.}
2. e4 {This pawn controls d5 and makes room for the bishop on f1.}
2... e5 {The two central pawns now face each other. White's knight attacks e5,
and Black's knight defends it.}
3. Bc4 {White aims the bishop at f7, a pawn protected only by the king.}
3... Nd4 {Black offers the e5 pawn. The knight on d4 also eyes c2, where a
check could fork the king and rook.}
4. Nxe5 {White grabs the pawn. From f3 the knight guarded g5. Which black piece
can use that square now?}
4... Qg5 {A double attack. Black threatens both the knight on e5 and the pawn
on g2.}
5. Nxf7 {White forks the queen and rook. Before counting the material, look for
Black's threats against the king.}
5... Qxg2 {The queen escapes the fork with a capture and now attacks the rook
on h1.}
6. Rf1 {White saves the rook on f1. That square is no longer available to the
white king.}
6... Qxe4+ {The queen checks down the open e-file. The knight on d4 is close
enough to join the attack.}
7. Be2 {White blocks the check, but the bishop is pinned to the king. Which
knight move would give check on a square the bishop guards?}
7... Nf3# {The e2 bishop cannot take the knight without exposing its king to
the queen. White's own pieces occupy every escape square.}
0-1$pgn$),
      jsonb_build_object('pgn', $pgn$[Event "Grandmaster Academy - The returning bishop"]
[Site "https://gmacademy.app/demo/"]
[Date "????.??.??"]
[Round "3"]
[White "ChessDir Reviewer"]
[Black "Indigo Bishop"]
[Result "1/2-1/2"]
[Annotator "Grandmaster Academy"]
[PlyCount "25"]
[Termination "normal"]

{This game ends without a capture. Track the black knight and the light-squared
bishop once both kings have castled.}
1. e4 {White claims central space and clears a diagonal for the bishop.}
1... e5 {Black replies symmetrically and controls d4.}
2. Nf3 {The knight attacks the pawn on e5.}
2... Nc6 {Black develops a knight to defend e5.}
3. Bb5 {This is the Ruy Lopez. The bishop puts pressure on the knight defending
e5.}
3... a6 {The pawn attacks the bishop. White can exchange it for the knight or
retreat.}
4. Ba4 {Retreating to a4 keeps the pressure on c6.}
4... Nf6 {Black develops the other knight with an attack on e4.}
5. O-O {White castles. The king moves to g1 and the rook comes to f1.}
5... Be7 {The bishop steps off f8 so Black can castle too.}
6. Re1 {The rook guards the e4 pawn along the e-file.}
6... b5 {Black gains space on the queenside and attacks the bishop again.}
7. Bb3 {From b3 the bishop points toward f7.}
7... O-O {Both kings have castled. Neither side can castle again.}
8. d3 {The d-pawn supports e4 and opens a diagonal for the bishop on c1.}
8... d6 {Black adds another defender to e5.}
9. c3 {First appearance. The c-pawn vacates c2 for the bishop. Remember this
position with Black to move.}
9... Na5 {Black's knight chases the bishop on b3.}
10. Bc2 {The bishop finds shelter on c2, where it protects the pawn on d3.}
10... Nc6 {The knight returns to c6. Which white move would restore the
position after 9.c3?}
11. Bb3 {Second appearance. The same pieces occupy the same squares, with Black
to move and the same legal options.}
11... Na5 {Black chases the bishop again. The first position is one more cycle
away.}
12. Bc2 {Again the bishop retreats to c2. White could have chosen a different
retreat to break the cycle.}
12... Nc6 {The knight returns to c6. Look at the position after 9.c3 and
compare it with the next move.}
13. Bb3 {Draw claimed. The same position occurred after 9.c3, 11.Bb3 and
13.Bb3. Black had the move and the same legal options each time.}
1/2-1/2$pgn$)
    )
  );
end
$fn$;
revoke all on function public.academy_reviewer134(text) from public, anon, authenticated, service_role;
grant execute on function public.academy_reviewer134(text) to anon;
notify pgrst, 'reload schema';
