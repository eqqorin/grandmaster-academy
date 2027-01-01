#![cfg(not(target_arch = "wasm32"))]

use gma_engine::{search::UciSession, Board};
use std::sync::atomic::AtomicBool;

#[cfg(feature = "quiet-discoveries")]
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

// The repetition history matters for the rook ending. Replay the moves
// since the last irreversible move before asking for the engine's choice.
fn replay<const N: usize>(
    start: &str,
    moves: [&str; N],
    expected: &str,
) -> Result<(), &'static str> {
    let mut board = Board::from_fen(start)?;
    let mut history = [const { String::new() }; N];
    for (fen, token) in history.iter_mut().zip(moves) {
        *fen = board.to_fen();
        let mut chosen = None;
        board.legal_moves(|mv| {
            if mv.matches_uci(token) {
                chosen = Some(mv);
            }
        });
        let _ = board.make_move(chosen.ok_or("missing replay move")?);
    }
    let result = UciSession::default().search(
        &board.to_fen(),
        &history.each_ref().map(String::as_str),
        64,
        10_000,
        20_000,
        &AtomicBool::new(false),
    )?;
    assert_eq!(result.best_move.as_deref(), Some(expected));
    Ok(())
}

#[test]
fn retain_the_winning_pawn_break() -> Result<(), &'static str> {
    replay(
        "8/1p3pkp/p1p3p1/P2r4/2NP4/2Q4P/1P3rPK/8 w - - 0 32",
        ["c4e3", "d5b5"],
        "d4d5",
    )
}

#[test]
fn retain_the_mating_route_in_the_rook_ending() -> Result<(), &'static str> {
    replay(
        "6r1/7R/5R2/8/6k1/3K4/8/8 w - - 0 83",
        [
            "d3e2", "g4g5", "f6f7", "g8e8", "e2f3", "e8c8", "f3e4", "c8c4", "e4d3", "c4h4", "h7g7",
            "g5h6", "f7c7", "h4a4", "g7e7", "a4a3", "d3e4", "a3a6", "e4f5", "a6a5", "f5f6", "a5a6",
            "f6e5", "a6a5", "e5f6", "a5a6", "e7e6", "a6a5",
        ],
        "c7b7",
    )
}

#[cfg(feature = "quiet-discoveries")]
#[test]
fn hold_the_bishop_ending_by_repetition() -> Result<(), &'static str> {
    replay(
        "3R4/8/7p/6P1/5K2/2k1BP1q/8/8 w - - 0 56",
        ["e3d4", "c3d2"],
        "d4f6",
    )
}

#[cfg(feature = "quiet-discoveries")]
#[test]
fn preserve_the_knight_sacrifice_when_several_pieces_can_check() -> Result<(), &'static str> {
    replay(
        "8/2R2Qpk/1p5p/1P1r4/3P4/P3P2n/1B2Kbq1/2R5 b - - 0 37",
        [],
        "h3f4",
    )
}

#[cfg(feature = "quiet-discoveries")]
#[test]
fn keep_the_queen_follow_up_when_only_the_knight_can_uncover_check() -> Result<(), &'static str> {
    replay(
        "r1b2r1k/1p2qp1p/4pN2/p1p1Q3/3p4/3P4/PPP2PPP/4RRK1 w - - 0 22",
        [],
        "e5g5",
    )
}
