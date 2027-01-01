#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn retreat_instead_of_simplifying_into_a_pawn_race() -> Result<(), &'static str> {
    let fen = "6k1/3R1b1p/3b4/2p2p2/p2B4/2P2N1P/4rPP1/6K1 w - - 0 30";
    for limit in [10_000, 20_000, 50_000] {
        let result =
            UciSession::default().search(fen, &[], 64, 10_000, limit, &AtomicBool::new(false))?;
        assert_eq!(result.best_move.as_deref(), Some("d4e3"));
    }
    Ok(())
}

#[test]
fn keep_counterplay_before_the_exchange() -> Result<(), &'static str> {
    // A premature 28.Ra1 allows ...Ra2. The active 28.Rb7 attacks the bishop.
    let fen = "6k1/2b2b1p/2p5/5p2/p2B4/2P2N1P/4rPP1/1R4K1 w - - 0 28";
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, 20_000, &AtomicBool::new(false))?;
    assert_eq!(result.best_move.as_deref(), Some("b1b7"));
    Ok(())
}

#[test]
fn clear_the_diagonal_to_the_rook() -> Result<(), &'static str> {
    // In the other continuation 26...Bb3 27.Re1 a4, c4 uncovers the
    // bishop on d4 against b2. Taking the knight route right away misses it.
    let fen = "6k1/2b4p/2p5/5p2/p2B4/1bP2N1P/1r3PP1/4R1K1 w - - 0 28";
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, 20_000, &AtomicBool::new(false))?;
    assert!(result.nodes <= 20_000);
    assert_eq!(result.best_move.as_deref(), Some("c3c4"));
    Ok(())
}
