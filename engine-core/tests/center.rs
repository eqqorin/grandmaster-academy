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

#[test]
fn avoid_shutting_in_the_bishop_after_a_wing_pawn_push() -> Result<(), &'static str> {
    let fen = "rn1qkbnr/pp2pppp/2p5/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR b KQkq - 0 4";
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, 20_000, &AtomicBool::new(false))?;
    let mv = result.best_move.as_deref().ok_or("no move")?;
    assert_ne!(mv, "e7e6", "5.g4 Be4 6.f3 traps the bishop");
    Ok(())
}

#[test]
fn start_the_bishop_trap_with_the_g_pawn() -> Result<(), &'static str> {
    choose(
        "rn1qkbnr/pp3ppp/2p1p3/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR w KQkq - 0 5",
        20_000,
        "g2g4",
    )
}

#[test]
fn follow_the_bishop_retreat_with_the_f_pawn() -> Result<(), &'static str> {
    choose(
        "rn1qkbnr/pp3ppp/2p1p3/3pP3/3Pb1PP/8/PPP2P2/RNBQKBNR w KQkq - 1 6",
        20_000,
        "f2f3",
    )
}
