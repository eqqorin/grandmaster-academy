#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn stop_the_outside_pawn_after_the_rook_exchange() -> Result<(), &'static str> {
    // After 23.Rxa5 bxa5, 24.Bd4? permits ...a4. The rook can still get to a1.
    let fen = "5rk1/2b2b1p/2p5/p4p2/8/2P1B2P/3N1PP1/4R1K1 w - - 0 24";
    for nodes in [10_000, 20_000, 50_000, 100_000] {
        let result =
            UciSession::default().search(fen, &[], 64, 10_000, nodes, &AtomicBool::new(false))?;
        assert_eq!(result.best_move.as_deref(), Some("e1a1"));
    }
    Ok(())
}
