use gma_engine::{
    eval::evaluate,
    search::{search, SearchResult, ENGINE_ID},
    Board,
};

fn play(board: &mut Board, uci: &str) {
    let mut found = None;
    board.legal_moves(|mv| {
        if mv.uci() == uci {
            found = Some(mv);
        }
    });
    let mv = found.unwrap_or_else(|| panic!("Illegal {uci} for {}", board.to_fen()));
    let _ = board.make_move(mv);
}

fn solve(fen: &str, depth: u8) -> (SearchResult, Board) {
    let result = search(fen, &[], depth, 0).unwrap();
    assert_eq!(result.engine_id, ENGINE_ID);
    assert!(result.nodes > 0);
    assert_eq!(result.best_move.as_ref(), result.pv.first());
    assert_ne!(result.score_cp.is_some(), result.mate_in.is_some());
    let mut board = Board::from_fen(fen).unwrap();
    for mv in &result.pv {
        play(&mut board, mv);
    }
    (result, board)
}

fn assert_mate(fen: &str, depth: u8, distance: i32, first: &str) -> SearchResult {
    let (r, mut end) = solve(fen, depth);
    assert_eq!(r.mate_in, Some(distance), "{r:?}");
    assert_eq!(r.best_move.as_deref(), Some(first));
    assert!(end.in_check(), "{r:?}");
    assert_eq!(end.perft(1), 0);
    r
}

#[test]
fn back_rank_mate_in_one_at_depth_four() {
    let r = assert_mate("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", 4, 1, "a1a8");
    assert_eq!(r.pv.len(), 1);
}

#[test]
fn mate_in_two_and_signed_distance_for_defender() {
    let fen = "7k/8/5K2/8/8/8/8/5Q2 w - - 0 1";
    let r = assert_mate(fen, 4, 2, "f1g1");
    assert_eq!(r.pv, ["f1g1", "h8h7", "g1g7"]);
    let mut b = Board::from_fen(fen).unwrap();
    play(&mut b, "f1g1");
    assert_eq!(b.perft(1), 1); // The mating line covers every legal defense.
    assert_mate(&b.to_fen(), 4, -1, "h8h7");
}

#[test]
fn qsearch_rejects_poisoned_queen_at_one_ply() {
    // Qxd5? takes an undefended queen but abandons e1. Black has Rxe1#.
    let fen = "4r1k1/5ppp/8/3q4/8/8/5PPP/3QN1K1 w - - 0 1";
    let mut trap = Board::from_fen(fen).unwrap();
    play(&mut trap, "d1d5");
    assert!(evaluate(&trap) < -500);
    assert_mate(&trap.to_fen(), 1, 1, "e8e1");
    let (r, _) = solve(fen, 1);
    assert_eq!(r.depth, 1);
    assert!(r.best_move.is_some());
    assert_ne!(r.best_move.as_deref(), Some("d1d5"));
    assert!(r.score_cp.is_some());
}

#[test]
fn qsearch_preserves_own_queen_against_pawn_recapture() {
    let fen = "6k1/8/4p3/3r4/8/8/8/3Q2K1 w - - 0 1";
    let mut trap = Board::from_fen(fen).unwrap();
    play(&mut trap, "d1d5");
    play(&mut trap, "e6d5");
    assert!(evaluate(&trap) < 0);
    let (r, _) = solve(fen, 1);
    assert_ne!(r.best_move.as_deref(), Some("d1d5"));
    assert!(r.score_cp.unwrap() > 250);
}

#[test]
fn knight_fork_wins_queen_at_depth_four() {
    let fen = "2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 1";
    let (r, _) = solve(fen, 4);
    assert_eq!(r.depth, 4);
    assert_eq!(r.pv[0], "d5e7"); // Ne7+
    assert_eq!(r.pv[2], "e7c8"); // Nxc8
    assert!(r.score_cp.unwrap() > 300);
}

#[test]
fn game_history_requires_two_prior_visits() {
    let losing = "7k/8/8/8/8/4q3/8/K7 w - - 8 12";
    let previous = "7k/8/8/8/8/4q3/8/1K6 b - - 5 10";
    assert!(solve(losing, 3).0.score_cp.unwrap() < -800);
    let r = search(losing, &[previous, losing], 3, 0).unwrap();
    assert!(r.score_cp.is_some_and(|cp| cp < -800));
    let r = search(losing, &[previous, previous, losing], 3, 0).unwrap();
    assert_eq!(r.best_move.as_deref(), Some("a1b1"));
    assert_eq!(r.score_cp, Some(0));

    let winning = "7k/8/8/8/8/8/4Q3/K7 w - - 8 12";
    let mut repeated = Board::from_fen(winning).unwrap();
    let best = solve(winning, 3).0.best_move.unwrap();
    play(&mut repeated, &best);
    let r = search(winning, &[&repeated.to_fen()], 3, 0).unwrap();
    assert_eq!(r.best_move.as_deref(), Some(best.as_str()));
    let prior = repeated.to_fen();
    let r = search(winning, &[&prior, &prior], 3, 0).unwrap();
    assert_ne!(r.best_move, Some(best));
    assert!(r.score_cp.unwrap() > 800);
}

#[test]
fn terminal_positions_and_invalid_input() {
    let (mate, _) = solve("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1", 2);
    assert_eq!(mate.mate_in, Some(0));
    assert!(mate.best_move.is_none());
    for fen in [
        "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
        "7k/8/5K2/8/8/8/8/8 w - - 0 1",
        "7k/8/5K2/8/8/8/8/5Q2 w - - 100 51",
    ] {
        let (draw, _) = solve(fen, 2);
        assert_eq!(draw.score_cp, Some(0));
        assert!(draw.best_move.is_none());
    }
    let fen = "7k/8/5K2/8/8/8/8/5Q2 w - - 0 1";
    assert!(search(fen, &[], 0, 0).is_err());
    assert!(search(fen, &[], 65, 0).is_err());
    assert!(search(fen, &["bad history"], 1, 0).is_err());
}

#[test]
fn second_visit_cannot_save_mate_but_the_third_can() -> Result<(), &'static str> {
    use gma_engine::search::search_multi_pv;
    let mut b = Board::from_fen("7k/8/5KQ1/8/8/8/8/8 w - - 0 1")?;
    let mut history = Vec::new();
    for i in 0..2 {
        for mv in ["g6f5", "h8g8", "f5g6"] {
            history.push(b.to_fen());
            play(&mut b, mv);
        }
        let past: Vec<_> = history.iter().map(String::as_str).collect();
        let result = search(&b.to_fen(), &past, 3, 0)?;
        let lines = search_multi_pv(&b.to_fen(), &past, 3, 0, 2)?;
        assert_eq!(lines.lines.len(), 2);
        if i == 0 {
            assert_eq!(result.mate_in, Some(-1));
            assert!(lines.lines.iter().all(|line| line.score_cp < -29000));
        } else {
            assert_eq!(result.best_move.as_deref(), Some("g8h8"));
            assert_eq!(result.score_cp, Some(0));
            assert_eq!(lines.lines[0].score_cp, 0);
            assert!(lines.lines[1].score_cp < -29000);
        }
        history.push(b.to_fen());
        play(&mut b, "g8h8");
    }
    let mut past: Vec<_> = history.iter().map(String::as_str).collect();
    let fen = b.to_fen();
    past.push(&fen);
    let ended = search(&fen, &past, 4, 0)?;
    assert_eq!(ended.best_move, None);
    assert_eq!(ended.score_cp, Some(0));
    assert!(search_multi_pv(&fen, &past, 4, 0, 2)?.lines.is_empty());
    Ok(())
}
