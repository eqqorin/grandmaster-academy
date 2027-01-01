#![cfg(all(feature = "opening-balance", not(target_arch = "wasm32")))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn avoid_the_losing_bishop_chase() -> Result<(), &'static str> {
    let fen = "r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4";
    let r = UciSession::default().search(fen, &[], 64, 30000, 70272, &AtomicBool::new(false))?;
    // At one million nodes per alternative, ...Nxe4 scored -13 cp
    // and ...Bc5 scored -48 cp. ...a6 fell to -161 cp. Keep the exact
    // reference move as a separate target in experiments/tempo.
    assert!(matches!(r.best_move.as_deref(), Some("f6e4" | "f8c5")));
    Ok(())
}

#[test]
fn accept_the_second_pawn_in_the_scandinavian() -> Result<(), &'static str> {
    let fen = "rnbqkbnr/pp2pppp/2p5/3P4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3";
    let r = UciSession::default().search(fen, &[], 64, 30000, 50000, &AtomicBool::new(false))?;
    assert_eq!(r.best_move.as_deref(), Some("d5c6"));
    Ok(())
}

#[test]
fn pin_the_knight_on_the_open_file() -> Result<(), &'static str> {
    let fen = "r1bqkb1r/1pp2ppp/p1p5/4N3/4n3/8/PPPP1PPP/RNBQ1RK1 w kq - 0 7";
    let r = UciSession::default().search(fen, &[], 64, 30000, 50000, &AtomicBool::new(false))?;
    assert_eq!(r.best_move.as_deref(), Some("f1e1"));
    Ok(())
}
