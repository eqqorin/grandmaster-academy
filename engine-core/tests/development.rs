#![cfg(all(feature = "opening-development", not(target_arch = "wasm32")))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

fn choice(fen: &str, nodes: u64, expected: &[&str]) -> Result<(), &'static str> {
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, nodes, &AtomicBool::new(false))?;
    let actual = result.best_move.as_deref().ok_or("no move")?;
    assert!(
        expected.contains(&actual),
        "got {actual} at {nodes} nodes, expected {expected:?}"
    );
    assert!(result.nodes <= nodes);
    Ok(())
}

#[test]
fn develop_with_a_pin_instead_of_checking_with_the_queen() -> Result<(), &'static str> {
    choice(
        "r1b1kbnr/ppp1pppp/2n5/3q4/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq - 1 4",
        137_472,
        &["c8g4"],
    )
}

#[test]
fn avoid_the_bishop_tempo_after_the_d5_break() -> Result<(), &'static str> {
    choice(
        "r1bqk2r/1p1pnpb1/p1n1p1pp/2p5/P1B1P3/2NP1N2/1PP2PPP/R1BQR1K1 w kq - 0 9",
        120_000,
        // Nd5 remains the target. Bf4 avoids the loss after Be3 d5 and
        // scores -37 vs -90 for Be3 in the one-million-node comparison.
        &["c3d5", "c1f4"],
    )
}

#[test]
fn discover_check_while_preserving_the_bishop() -> Result<(), &'static str> {
    choice(
        "r1bqk2r/1p3pb1/p1n3pp/2pn4/P1B5/3PBN2/1PP2PPP/R2QR1K1 w kq - 0 12",
        61_312,
        &["e3c5"],
    )
}

#[test]
fn develop_the_bishop_after_the_early_check() -> Result<(), &'static str> {
    choice(
        "r1b1kbnr/ppp1pppp/2n5/8/3Pq3/5N2/PPP1BPPP/RNBQK2R b KQkq - 3 5",
        104_128,
        &["c8f5"],
    )
}
