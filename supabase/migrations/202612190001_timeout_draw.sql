-- Patch only the reviewed timeout branch. Keep the existing RPC grants, row
-- lock, version check, rating settlement and notification transaction.
do $migration$
declare
  definition text := pg_get_functiondef('public.academy_play(text,text,jsonb)'::regprocedure);
  old_block text := $old$g:=academy.finish(g,case when white_turn then '0-1' else '1-0' end,'Time');g:=academy.save_game(g);$old$;
  new_block text := $new$
       -- Replay only on flag fall, using the persisted, validated UCI moves.
       -- Board indices start at a1=1. Uppercase represents White.
       declare
         squares text[] := string_to_array('RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr',null);
         u text; piece text; src int; dst int; remaining text;
       begin
         foreach u in array g.moves loop
           src := ascii(u)-96 + 8*(substr(u,2,1)::int-1);
           dst := ascii(substr(u,3,1))-96 + 8*(substr(u,4,1)::int-1);
           piece := squares[src];
           if lower(piece)='p' then
             if squares[dst]='.' and abs(dst-src) in (7,9) then
               squares[dst + case when piece='P' then -8 else 8 end] := '.';
             end if;
             if length(u)=5 then
               piece := case when piece='P' then upper(right(u,1)) else lower(right(u,1)) end;
             end if;
           elsif lower(piece)='k' and abs(dst-src)=2 then
             if dst>src then
               squares[src+1] := squares[src+3]; squares[src+3] := '.';
             else
               squares[src-1] := squares[src-4]; squares[src-4] := '.';
             end if;
           end if;
           squares[dst] := piece;
           squares[src] := '.';
         end loop;
         remaining := array_to_string(squares,'');
         if (white_turn and remaining !~ '[prnbq]') or
            (not white_turn and remaining !~ '[PRNBQ]') then
           g:=academy.finish(g,'1/2-1/2','Time — opponent has only a king');
         else
           g:=academy.finish(g,case when white_turn then '0-1' else '1-0' end,'Time');
         end if;
         g:=academy.save_game(g);
       end;
$new$;
begin
  if strpos(definition,new_block)>0 then return; end if;
  if cardinality(string_to_array(definition,old_block))<>2 then
    raise exception 'Unexpected academy_play timeout implementation. Review before applying.';
  end if;
  execute replace(definition,old_block,new_block);
end $migration$;
