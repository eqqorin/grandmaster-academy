//! Regression positions drawn from the bitboard comparison. Rebuild the
//! default engine when comparing exact tactical choices across changes.
#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn finds_rook_tactics_at_both_node_budgets() -> Result<(), &'static str> {
    for (fen, target) in [
        ("8/1p6/p1p3r1/1kP5/6R1/5P1P/5K2/8 b - - 1 54", "g6g4"),
        ("7R/8/4p3/ppk1r3/6P1/1P6/1KP5/8 w - - 0 35", "h8h5"),
        ("8/1R6/2r1k3/p1P2p2/1P6/1K6/3R4/r7 w - - 0 49", "d2e2"),
        ("8/RR4pk/6r1/7p/P4P1P/4PKP1/1pr5/8 b - - 1 50", "c2c7"),
    ] {
        for nodes in [10_000, 20_000] {
            let result = UciSession::default().search(
                fen,
                &[],
                64,
                10_000,
                nodes,
                &AtomicBool::new(false),
            )?;
            assert!(result.nodes <= nodes);
            assert_eq!(
                result.best_move.as_deref(),
                Some(target),
                "{fen} at {nodes} nodes"
            );
        }
    }
    Ok(())
}

#[test]
fn hold_with_check_instead_of_losing_the_pawn_race() -> Result<(), &'static str> {
    // After 34.Rxc6? bxc6 35.g6 Ke6, the black king catches the g-pawn
    // and the c-pawn promotes. 34.Rd7+! keeps the rook and counterplay.
    let fen = "8/1pR5/2r5/3k2Pp/7P/P1p1P1K1/5P2/8 w - - 3 34";
    for nodes in [10_000, 20_000] {
        let result =
            UciSession::default().search(fen, &[], 64, 10_000, nodes, &AtomicBool::new(false))?;
        assert!(result.nodes <= nodes);
        assert_eq!(result.best_move.as_deref(), Some("c7d7"), "{nodes} nodes");
    }
    Ok(())
}

#[test]
fn preserve_rook_activity_after_king_maneuver() -> Result<(), &'static str> {
    // 53.e5? Rxf5 gives away White's advantage. Rd7 keeps the rook active on the seventh rank.
    // Reproduce 52.Kc2 Kg7. These are both reversible plies since the
    // capture, exactly the history the UCI driver passes to search.
    let history = [
        "5k2/2R2p2/5r2/2P2P2/4P1pP/2P5/1K6/8 w - - 0 52",
        "5k2/2R2p2/5r2/2P2P2/4P1pP/2P5/2K5/8 b - - 1 52",
    ];
    let fen = "8/2R2pk1/5r2/2P2P2/4P1pP/2P5/2K5/8 w - - 2 53";
    let result =
        UciSession::default().search(fen, &history, 64, 10_000, 20_000, &AtomicBool::new(false))?;
    assert!(result.nodes <= 20_000);
    assert_eq!(result.best_move.as_deref(), Some("c7d7"));
    Ok(())
}
