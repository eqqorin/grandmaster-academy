//! Tactical regression from the ninth game in the archived pawn-race trial.
#![cfg(not(target_arch = "wasm32"))]
use gma_engine::search::UciSession;
use std::sync::atomic::AtomicBool;

#[test]
fn avoid_a_pawn_grab_that_leaves_the_knight_trapped() -> Result<(), &'static str> {
    // 20.Bxb6? axb6 21.Rxa8 Rxa8 22.Rxe5 Ra1 23.Re1 Ba2!
    let fen = "r4rk1/p4b1p/1pp5/4bp2/1P6/2P1B2P/5PP1/RN2R1K1 w - - 3 20";
    let history = [
        "r1b2rk1/p6p/1pp5/4bp2/1P6/2P1B2P/5PP1/RN1R2K1 b - - 0 18",
        "r4rk1/p6p/1pp1b3/4bp2/1P6/2P1B2P/5PP1/RN1R2K1 w - - 1 19",
        "r4rk1/p6p/1pp1b3/4bp2/1P6/2P1B2P/5PP1/RN2R1K1 b - - 2 19",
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
        assert!(result.nodes <= nodes);
        assert_eq!(result.best_move.as_deref(), Some("a1a3"), "{nodes} nodes");
    }
    Ok(())
}

#[test]
fn add_a_second_attacker_instead_of_pushing_the_pawn() -> Result<(), &'static str> {
    let fen = "6k1/5b1p/1pp5/5p2/1P6/2P4P/5PP1/rN2R1K1 b - - 2 23";
    let result =
        UciSession::default().search(fen, &[], 64, 10_000, 1_200, &AtomicBool::new(false))?;
    assert!(result.nodes <= 1_200);
    assert_eq!(result.best_move.as_deref(), Some("f7a2"));
    Ok(())
}
