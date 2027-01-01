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
fn only_a_third_visit_in_played_history_scores_a_draw() -> Result<(), &'static str> {
    let losing = "7k/8/8/8/8/4q3/8/K7 w - - 8 12";
    let previous = "7k/8/8/8/8/4q3/8/1K6 b - - 5 10";
    let second = search(losing, &[previous, losing], 3, 0)?;
    assert!(second.score_cp.is_some_and(|score| score < -800));
    let third = search(losing, &[previous, previous, losing], 3, 0)?;
    assert_eq!(third.best_move.as_deref(), Some("a1b1"));
    assert_eq!(third.score_cp, Some(0));

    let winning = "7k/8/8/8/8/8/4Q3/K7 w - - 8 12";
    let mut repeated = Board::from_fen(winning)?;
    let best = search(winning, &[], 3, 0)?
        .best_move
        .ok_or("No winning move")?;
    play(&mut repeated, &best);
    let child = repeated.to_fen();
    let second = search(winning, &[&child], 3, 0)?;
    assert_eq!(second.best_move.as_deref(), Some(best.as_str()));
    assert!(second.score_cp.is_some_and(|score| score > 800));
    let third = search(winning, &[&child, &child], 3, 0)?;
    assert_ne!(third.best_move.as_deref(), Some(best.as_str()));
    assert!(third.score_cp.is_some_and(|score| score > 800));
    Ok(())
}

#[test]
fn a_second_visit_does_not_escape_mate() -> Result<(), &'static str> {
    // Qf5 Kg8 Qg6+ Kh8 returns to the start. White still has Qg7#.
    let cycle = [
        "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
        "7k/8/5K2/5Q2/8/8/8/8 b - - 1 1",
        "6k1/8/5K2/5Q2/8/8/8/8 w - - 2 2",
        "6k1/8/5KQ1/8/8/8/8/8 b - - 3 2",
        "7k/8/5KQ1/8/8/8/8/8 w - - 4 3",
        "7k/8/5K2/5Q2/8/8/8/8 b - - 5 3",
        "6k1/8/5K2/5Q2/8/8/8/8 w - - 6 4",
        "6k1/8/5KQ1/8/8/8/8/8 b - - 7 4",
        "7k/8/5KQ1/8/8/8/8/8 w - - 8 5",
    ];
    let second = search(cycle[3], &cycle[..3], 3, 0)?;
    assert_eq!(second.mate_in, Some(-1));
    let third = search(cycle[7], &cycle[..7], 3, 0)?;
    assert_eq!(third.score_cp, Some(0));
    assert_eq!(third.best_move.as_deref(), Some("g8h8"));
    let root = search(cycle[8], &cycle[..8], 3, 0)?;
    assert!(root.best_move.is_none());
    assert_eq!(root.score_cp, Some(0));
    Ok(())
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
fn philidors_legacy_sacrifices_the_queen_for_smothered_mate() {
    let fen = "5rk1/5Npp/8/3Q4/8/8/8/6K1 w - - 0 1";
    let r = assert_mate(fen, 6, 3, "f7h6");
    assert_eq!(r.pv, ["f7h6", "g8h8", "d5g8", "f8g8", "h6f7"]);
    let mut b = Board::from_fen(fen).expect("valid smothered mate fixture");
    for (ply, mv) in r.pv.iter().enumerate() {
        if ply % 2 == 1 {
            assert_eq!(b.perft(1), 1, "forced reply at ply {ply}");
        }
        play(&mut b, mv);
    }
}

#[cfg(not(target_arch = "wasm32"))]
#[test]
fn discover_check_and_attack_the_knight_on_f5() -> Result<(), &'static str> {
    use gma_engine::search::UciSession;
    use std::sync::atomic::AtomicBool;

    // Puzzle 02nDq. Both Ng3+ and Nf4+ reveal the rook on e1, but
    // only Ng3+ also attacks f5. Check both sides of the old depth transition.
    let fen = "r3k2r/ppnq2pp/2pb1p2/3p1n2/3P4/P2Q1N2/1PPBNPPP/R3R1K1 w kq - 3 14";
    for nodes in [2_000, 5_000, 10_000, 20_000] {
        let r =
            UciSession::default().search(fen, &[], 64, 30000, nodes, &AtomicBool::new(false))?;
        assert_eq!(r.best_move.as_deref(), Some("e2g3"), "limit {nodes}");
    }
    Ok(())
}

#[cfg(not(target_arch = "wasm32"))]
#[test]
fn keep_the_castled_king_covered_after_bf4() -> Result<(), &'static str> {
    use gma_engine::search::UciSession;
    use std::sync::atomic::AtomicBool;

    // Knight-check match 2, after 11.Bf4. The last irreversible move
    // was 10...a6. The previous search returned 11...g5 at 89,792 nodes.
    // 12.Nxg5 Bxg5 13.Bxh7+ opens the king. Keep the rook defense.
    let history = ["r2q1rk1/1ppbbppp/p1n1p3/3pP3/3P4/2PB1N2/PP1B1PPP/R2QR1K1 w - - 0 11"];
    let fen = "r2q1rk1/1ppbbppp/p1n1p3/3pP3/3P1B2/2PB1N2/PP3PPP/R2QR1K1 b - - 1 11";
    for limit in [10_000, 50_000, 89_792, 100_000, 200_000, 1_000_000] {
        let r = UciSession::default().search(
            fen,
            &history,
            64,
            30_000,
            limit,
            &AtomicBool::new(false),
        )?;
        assert_eq!(r.nodes, limit);
        let mv = r.best_move.as_deref().ok_or("expected a defense")?;
        assert_eq!(mv, "a8c8", "limit {limit}");
    }
    Ok(())
}

#[cfg(not(target_arch = "wasm32"))]
#[test]
fn do_not_chase_the_bishop_when_the_knight_can_sacrifice() -> Result<(), &'static str> {
    use gma_engine::search::UciSession;
    use std::sync::atomic::AtomicBool;

    // The intact shield in the archived position is about to be breached.
    let fen = "2rq1rk1/p2nbppp/bpp1p3/8/2PPQB2/1P3NP1/P4PBP/R4RK1 b - - 2 13";
    let history = [
        "r2q1rk1/p2nbppp/bpp1p3/8/2PPQ3/1P3NP1/P4PBP/R1B2RK1 b - - 0 12",
        "2rq1rk1/p2nbppp/bpp1p3/8/2PPQ3/1P3NP1/P4PBP/R1B2RK1 w - - 1 13",
    ];
    let r =
        UciSession::default().search(fen, &history, 64, 30_000, 89_792, &AtomicBool::new(false))?;
    assert_eq!(r.nodes, 89_792);
    assert_eq!(r.best_move.as_deref(), Some("d7f6"));
    Ok(())
}

// Bratko–Kopec positions 1 and 15. Fixtures verified against the EPD
// published at https://www.chessprogramming.net/python-chess/.
#[test]
fn bk01_queen_sacrifice_for_mate_in_three() {
    let fen = "1k1r4/pp1b1R2/3q2pp/4p3/2B5/4Q3/PPP2B2/2K5 b - - 0 1";
    let result = assert_mate(fen, 5, 3, "d6d1");
    assert_eq!(result.pv, ["d6d1", "c1d1", "d7g4", "d1c1", "d8d1"]);
}

#[cfg(not(target_arch = "wasm32"))]
#[test]
fn bk15_sacrifice_before_taking_the_rook() -> Result<(), &'static str> {
    use gma_engine::search::UciSession;
    use std::sync::atomic::AtomicBool;
    let fen = "2r3k1/1p2q1pp/2b1pr2/p1pp4/6Q1/1P1PP1R1/P1PN2PP/5RK1 w - - 0 1";
    let r = UciSession::default().search(fen, &[], 64, 30_000, 89_792, &AtomicBool::new(false))?;
    assert_eq!(r.best_move.as_deref(), Some("g4g7"));
    let mut b = Board::from_fen(fen)?;
    for token in &r.pv {
        play(&mut b, token);
    }
    assert!(r.score_cp.is_some_and(|cp| cp > 0));
    Ok(())
}

#[cfg(not(target_arch = "wasm32"))]
#[test]
fn do_not_create_a_second_king_cover_gap() -> Result<(), &'static str> {
    use gma_engine::search::UciSession;
    use std::sync::atomic::AtomicBool;

    // At 10,000 nodes the unrestricted extension introduced ...g5
    // in both games after ...h6 had already weakened the king's cover.
    for (fen, history, expected) in [
        (
            "3r1rk1/p4pp1/2p2n1p/q7/3pPB2/3P1B2/5PPP/3Q1RK1 b - - 4 21",
            &[
                "r3k2r/p4pp1/2pB1n1p/q7/3pP3/3P4/4BPPP/3Q1RK1 b kq - 0 19",
                "3rk2r/p4pp1/2pB1n1p/q7/3pP3/3P4/4BPPP/3Q1RK1 w k - 1 20",
                "3rk2r/p4pp1/2p2n1p/q7/3pPB2/3P4/4BPPP/3Q1RK1 b k - 2 20",
                "3r1rk1/p4pp1/2p2n1p/q7/3pPB2/3P4/4BPPP/3Q1RK1 w - - 3 21",
            ][..],
            "f8e8",
        ),
        (
            "rn1q1rk1/p1p2pp1/1p1ppn1p/8/2PP1B2/P2QPN2/1P3PPP/R4RK1 b - - 0 12",
            &[][..],
            "b8c6",
        ),
    ] {
        let r = UciSession::default().search(
            fen,
            history,
            64,
            30_000,
            10_000,
            &AtomicBool::new(false),
        )?;
        assert_eq!(r.best_move.as_deref(), Some(expected), "{fen}");
    }
    Ok(())
}
