#![cfg(not(target_arch = "wasm32"))]

use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn choose_the_discovered_check_that_preserves_material() -> Result<(), &'static str> {
    // After 11...Nxd5 the two checking captures from e3 have very different continuations.
    let fen = "r1bqk2r/1p3pb1/p1n3pp/2pn4/P1B5/3PBN2/1PP2PPP/R2QR1K1 w kq - 0 12";
    for nodes in [61_312, 100_000, 200_000] {
        let result =
            UciSession::default().search(fen, &[], 64, 10_000, nodes, &AtomicBool::new(false))?;
        assert!(result.nodes <= nodes);
        assert_eq!(result.best_move.as_deref(), Some("e3c5"), "{nodes} nodes");
    }
    Ok(())
}
