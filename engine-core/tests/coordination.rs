#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

// The queen attacks both minor pieces. Na6 saves the knight and
// defends the bishop. Bb6 lets the passed c-pawn advance freely.
#[test]
fn escape_the_queen_fork_without_releasing_the_passer() -> Result<(), &'static str> {
    let history = [
        "8/2N4p/2p3k1/2B2p2/8/1R5P/5PP1/q6K w - - 0 44",
        "8/2N4p/2p3k1/2B2p2/8/1R5P/5PPK/q7 b - - 1 44",
        "8/2N4p/2p3k1/2B1qp2/8/1R5P/5PPK/8 w - - 2 45",
        "8/2N4p/2p3k1/2B1qp2/8/6RP/5PPK/8 b - - 3 45",
    ];
    let fen = "8/2N2k1p/2p5/2B1qp2/8/6RP/5PPK/8 w - - 4 46";
    for limit in [20_000, 10_000, 50_000] {
        let result = UciSession::default().search(
            fen,
            &history,
            64,
            10_000,
            limit,
            &AtomicBool::new(false),
        )?;
        assert_eq!(result.best_move.as_deref(), Some("c7a6"), "{limit} nodes");
        assert!(result.nodes <= limit);
    }
    Ok(())
}

#[test]
fn the_color_reversed_fork_also_preserves_the_blockade() -> Result<(), &'static str> {
    let fen = "8/5ppk/6rp/8/2b1QP2/2P5/2n2K1P/8 b - - 4 46";
    for limit in [10_000, 20_000, 50_000] {
        let result =
            UciSession::default().search(fen, &[], 64, 10_000, limit, &AtomicBool::new(false))?;
        assert_eq!(result.best_move.as_deref(), Some("c2a3"), "{limit} nodes");
        assert!(result.nodes <= limit);
    }
    Ok(())
}

#[test]
fn keep_active_defense_when_a_rook_and_bishop_face_a_queen() -> Result<(), &'static str> {
    // The king is supporting counterplay. Overweighting queen checks
    // here led to 47.Rd3+ and a loss in the archived continuation.
    let fen = "8/7p/8/2BK4/8/1k5P/3R1PP1/q7 w - - 0 47";
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, 20_000, &AtomicBool::new(false))?;
    assert_eq!(result.best_move.as_deref(), Some("f2f3"));
    Ok(())
}
