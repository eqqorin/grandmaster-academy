#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

// 48.Bd4 guards both a1 and e5. 48.Be3 lets Black's king penetrate.
#[test]
fn prevent_the_king_from_escorting_the_passer() -> Result<(), &'static str> {
    let fen = "8/B1N2b1p/2p5/5k2/8/p4K1P/6P1/8 w - - 4 48";
    let history = [
        "8/2N2b1p/2p3k1/8/3B4/p6P/5KP1/8 w - - 0 46",
        "8/2N2b1p/2p3k1/8/3B4/p4K1P/6P1/8 b - - 1 46",
        "8/2N2b1p/2p5/6k1/3B4/p4K1P/6P1/8 w - - 2 47",
        "8/B1N2b1p/2p5/6k1/8/p4K1P/6P1/8 b - - 3 47",
    ];
    for nodes in [10_000, 20_000, 50_000] {
        let result = UciSession::default().search(
            fen,
            &history,
            64,
            10_000,
            nodes,
            &AtomicBool::new(false),
        )?;
        assert_eq!(result.best_move.as_deref(), Some("a7d4"));
        assert!(result.nodes <= nodes);
    }
    Ok(())
}
