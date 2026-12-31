-- Requires the Academy account, rate limit and engine evaluation migrations.
-- Only a validated pair can add data. No cross-user joins on historical FENs.
begin;
alter table academy.engine_evaluations enable row level security;
-- Retain attribution for historical labels while accepting the new network.
alter table academy.engine_evaluations
  drop constraint engine_evaluations_engine_check,
  drop constraint engine_evaluations_depth_check,
  add constraint engine_evaluations_engine_check check
    (engine in ('Stockfish 19 Lite','Stockfish 19 Full','Crownforge')),
  add constraint engine_evaluations_depth_check check
    (case when engine='Crownforge' then depth between 1 and 64 else depth between 6 and 18 end);
revoke all on academy.engine_evaluations from public, anon, authenticated;

create table academy.active_learning_queue (
  id bigint generated always as identity primary key,
  fen text not null unique,
  gma_eval_cp integer not null check (gma_eval_cp between -20000 and 20000),
  reference_eval_cp integer not null check (reference_eval_cp between -20000 and 20000),
  game_result text not null check (game_result in ('1-0','0-1','1/2-1/2','*')),
  engine_version text not null check (engine_version ~ '^gma-engine-v[0-9]{1,2}[.][0-9]{1,2}(-nnue|-smp-tb)?$'),
  reference_engine text not null check (reference_engine='gma-deep'),
  gma_depth smallint not null check (gma_depth between 1 and 64),
  reference_depth smallint not null check (reference_depth between 1 and 64),
  collected_at timestamptz not null default now(),
  check (abs(gma_eval_cp-reference_eval_cp) >= 120),
  check (reference_depth >= gma_depth+2)
);
alter table academy.active_learning_queue enable row level security;
revoke all on academy.active_learning_queue from public, anon, authenticated;
-- No client policy. A dedicated read-only login can inherit this group.
do $$ begin
  if not exists (select from pg_roles where rolname='gma_trainer') then
    create role gma_trainer nologin noinherit;
  end if;
end $$;
grant usage on schema academy to gma_trainer;
grant select on academy.active_learning_queue to gma_trainer;
create policy training_export on academy.active_learning_queue for select to gma_trainer using (true);

-- Conservative quiet filter. Reject check, a pseudo-legal capture for the
-- mover (including pinned attackers), a promotion or an EP target. The client
-- canonicalizes non-capturable EP squares first. Recheck legality in training.
create function academy.quiet_root(f text) returns boolean
language plpgsql immutable strict set search_path='' as $$
declare
  board text := split_part(f,' ',1);
  white boolean := split_part(f,' ',2)='w';
  cells text[] := array_fill('.'::text,array[64]);
  i int := 1; j int; c text; d text; rank_fen text; start_i int;
  dr int; dc int; step_r int; step_c int; k int; moving boolean;
begin
  if octet_length(f)>120 or f !~ '^([prnbqkPRNBQK1-8]{1,8}/){7}[prnbqkPRNBQK1-8]{1,8} [wb] (-|K?Q?k?q?) - [0-9]{1,2} [1-9][0-9]{0,6}$'
     or f like '%  %' or board ~ '[1-8][1-8]' or regexp_count(board,'K')<>1 or regexp_count(board,'k')<>1
     or length(regexp_replace(board,'[^a-zA-Z]','','g'))>32 then return false; end if;
  foreach rank_fen in array string_to_array(board,'/') loop
    start_i := i;
    foreach c in array string_to_array(rank_fen,null) loop
      if c ~ '[1-8]' then i := i+c::int;
      else
        if lower(c)='p' and (i<9 or i>56) then return false; end if;
        cells[i] := c; i := i+1;
      end if;
    end loop;
    if i<>start_i+8 then return false; end if;
  end loop;
  for i in 1..64 loop
    c := cells[i];
    if c='.' then continue; end if;
    moving := (upper(c)=c)=white;
    if moving and ((c='P' and i<=16) or (c='p' and i>=49)) then return false; end if;
    for j in 1..64 loop
      d := cells[j];
      if d='.' or (upper(c)=c)=(upper(d)=d) or (not moving and lower(d)<>'k') then continue; end if;
      dr := (j-1)/8-(i-1)/8; dc := (j-1)%8-(i-1)%8;
      case lower(c)
        when 'p' then if abs(dc)=1 and dr=(case when c='P' then -1 else 1 end) then return false; end if;
        when 'n' then if abs(dr*dc)=2 then return false; end if;
        when 'k' then if greatest(abs(dr),abs(dc))=1 then return false; end if;
        else
          if (lower(c) in ('q','b') and abs(dr)=abs(dc)) or
             (lower(c) in ('q','r') and dr*dc=0) then
            step_r := sign(dr); step_c := sign(dc);
            k := i+8*step_r+step_c;
            while k<>j and cells[k]='.' loop k := k+8*step_r+step_c; end loop;
            if k=j then return false; end if;
          end if;
      end case;
    end loop;
  end loop;
  return true;
end $$;
revoke all on function academy.quiet_root(text) from public,anon,authenticated;

create function gma_access.collect_engine_pair(
 p_fen text,p_gma integer,p_reference integer,p_result text,p_version text,
 p_source text,p_depth integer,p_reference_depth integer,p_move text
) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); inserted bigint; canonical text;
begin
  if actor is null or not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
  if not coalesce(academy.consume('gma-pair:'||actor::text,30,interval '1 minute'),false) then return; end if;
  if p_gma is null or p_reference is null or abs(p_gma::bigint-p_reference)<120
     or p_move is null or p_move !~ '^[a-h][1-8][a-h][1-8]$'
     or not coalesce(academy.quiet_root(p_fen),false) then return; end if;
  canonical := array_to_string((string_to_array(p_fen,' '))[1:4],' ') || ' 0 1';
  insert into academy.active_learning_queue
     (fen,gma_eval_cp,reference_eval_cp,game_result,engine_version,reference_engine,gma_depth,reference_depth)
    values(canonical,p_gma,p_reference,p_result,p_version,p_source,p_depth,p_reference_depth)
    on conflict (fen) do nothing returning id into inserted;
  if inserted is not null and p_source='gma-deep' then
    insert into academy.engine_evaluations(fen,engine,depth,multi_pv,score_cp,mate_in,pv,best_move)
      values(p_fen,'Crownforge',p_reference_depth,1,
        case when split_part(p_fen,' ',2)='b' then -p_reference else p_reference end,
        null,array[p_move],p_move) on conflict do nothing;
  end if;
end $$;
create function public.collect_engine_pair(
 p_fen text,p_gma integer,p_reference integer,p_result text,p_version text,
 p_source text,p_depth integer,p_reference_depth integer,p_move text
) returns void language sql security invoker set search_path='' as $$
  select gma_access.collect_engine_pair($1,$2,$3,$4,$5,$6,$7,$8,$9)
$$;
revoke all on function gma_access.collect_engine_pair(text,int,int,text,text,text,int,int,text),
  public.collect_engine_pair(text,int,int,text,text,text,int,int,text) from public,anon,authenticated;
grant execute on function gma_access.collect_engine_pair(text,int,int,text,text,text,int,int,text),
  public.collect_engine_pair(text,int,int,text,text,text,int,int,text) to authenticated;
commit;
