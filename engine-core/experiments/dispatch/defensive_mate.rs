#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn avoid_mate_in_three_if_four_is_available() -> Result<(), &'static str> {
    // Round 8. Exhaustive postgame enumeration found these five legal replies
    // avoid forced mate in three. The remaining four replies allow it.
    let fen = "8/8/8/2p1P3/2Pp2b1/p2Bk3/1r6/2K5 w - - 1 59";
    let mut game = UciSession::default();
    let result = game.search(fen, &[], 64, 30000, 600000, &AtomicBool::new(false))?;
    assert!(result.nodes <= 600000);
    let mv = result.best_move.ok_or("missing defense")?;
    assert!(
        ["e5e6", "d3g6", "d3h7", "d3c2", "d3b1"].contains(&mv.as_str()),
        "shorter forced mate after {mv}"
    );
    Ok(())
}
