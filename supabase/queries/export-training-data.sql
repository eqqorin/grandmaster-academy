-- Existing GM Academy opt-in table. Run with psql -X -qAt.
-- The client verifies check, move legality and captures (including en passant)
-- before balancing and limiting. Limiting first biases the quiet sample.
WITH candidates AS (
    SELECT fen, score_cp, best_move, engine, depth, id,
           2 * (split_part(fen, ' ', 6)::bigint - 1)
             + (split_part(fen, ' ', 2) = 'b')::int AS ply,
           split_part(fen, ' ', 1) || ' ' || split_part(fen, ' ', 2)
             || ' ' || split_part(fen, ' ', 3) || ' ' || split_part(fen, ' ', 4) AS pos
    FROM academy.engine_evaluations
    WHERE engine IN ('Stockfish 19 Full', 'Stockfish 19 Lite')
      AND multi_pv = 1 AND mate_in IS NULL AND score_cp BETWEEN -800 AND 800
      AND best_move ~ '^[a-h][1-8][a-h][1-8]$'
      AND split_part(fen, ' ', 6) ~ '^[1-9][0-9]{0,8}$'
), unique_positions AS (
    SELECT DISTINCT ON (pos) fen, score_cp, best_move, ply
    FROM candidates WHERE ply >= 8
    ORDER BY pos, depth DESC, engine, id DESC
)
SELECT json_build_object('fen', fen, 'score_cp', score_cp, 'best_move', best_move,
                         'ply', ply, 'game_result', NULL) AS sample
FROM unique_positions;
