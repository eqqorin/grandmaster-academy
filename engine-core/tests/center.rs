#![cfg(all(feature = "opening-center", not(target_arch = "wasm32")))]

use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

fn choose(fen: &str, nodes: u64, expected: &str) -> Result<(), &'static str> {
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, nodes, &AtomicBool::new(false))?;
    assert!(result.nodes <= nodes);
    assert_eq!(
        result.best_move.as_deref(),
        Some(expected),
        "{fen} at {nodes} nodes"
    );
    Ok(())
}

#[test]
fn reinforce_the_center_instead_of_moving_the_knight_twice() -> Result<(), &'static str> {
    choose(
        "r2qkbnr/ppp1pppp/2n5/3pPb2/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 2 4",
        107_072,
        "e7e6",
    )
}

#[test]
fn resolve_the_center_before_white_can_push_with_tempo() -> Result<(), &'static str> {
    choose(
        "r1bqkbnr/ppp1pppp/2n5/3p4/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 1 3",
        39_296,
        "d5e4",
    )
}
