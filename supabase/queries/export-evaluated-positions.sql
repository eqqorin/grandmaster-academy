-- Alternative schema. Requires fen, ply, score_cp, best_move.
-- The source must contain Stockfish labels. game_result is optional.
-- Pass its score convention explicitly to the client with --pov.
WITH candidates AS (
    SELECT e.fen, e.ply, e.score_cp, e.best_move,
           to_jsonb(e)->>'game_result' AS game_result,
           regexp_replace(e.fen, ' [0-9]+ [0-9]+$', '') AS pos
    FROM public.evaluated_positions AS e
    WHERE e.ply >= 8 AND e.score_cp BETWEEN -800 AND 800
      AND e.best_move ~ '^[a-h][1-8][a-h][1-8]$'
      AND to_jsonb(e)->>'mate_in' IS NULL
      AND coalesce(to_jsonb(e)->>'multi_pv','1') = '1'
      AND coalesce(to_jsonb(e)->>'engine',to_jsonb(e)->>'engine_id','stockfish') ILIKE 'stockfish%'
), unique_positions AS (
    SELECT DISTINCT ON (pos) fen, score_cp, best_move, ply, game_result
    FROM candidates ORDER BY pos, ply, fen, best_move, score_cp, game_result
)
SELECT json_build_object('fen', fen, 'score_cp', score_cp, 'best_move', best_move,
                         'ply', ply, 'game_result', game_result) AS sample
FROM unique_positions;
