#![cfg(all(feature = "king-defense", not(target_arch = "wasm32")))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn unpin_the_knight_before_the_c_pawn_break() -> Result<(), &'static str> {
    let fen = "r2qkbnr/ppp1p1pp/2n5/1B1pNb2/3Pp3/2P5/PP3PPP/RNBQK2R b KQkq - 1 7";
    let r = UciSession::default().search(fen, &[], 64, 10000, 6400, &AtomicBool::new(false))?;
    assert_eq!(r.best_move.as_deref(), Some("f5d7"));
    Ok(())
}

#[test]
fn keep_the_pawn_shield_against_the_b_file_storm() -> Result<(), &'static str> {
    let fen = "r2q1rk1/4bppp/p1n1pn2/1p1p2B1/3P4/2N2Q1P/PPP1BPP1/1K1RR3 w - - 4 14";
    let r = UciSession::default().search(fen, &[], 64, 10000, 56704, &AtomicBool::new(false))?;
    assert_eq!(r.best_move.as_deref(), Some("f3e3"));
    Ok(())
}
