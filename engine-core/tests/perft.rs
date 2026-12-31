use gma_engine::{perft_bench, search_best_move, Board};
const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const KIWI: &str = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -";
fn counts(fen: &str, expected: &[u64]) {
    let mut board = Board::from_fen(fen).unwrap();
    let original = board;
    assert_eq!(Board::from_fen(&board.to_fen()).unwrap(), original);
    assert_eq!(board.perft(0), 1);
    for (i, &n) in expected.iter().enumerate() {
        assert_eq!(board.perft(i as u8 + 1), n, "depth {} for {fen}", i + 1);
        assert_eq!(board, original);
    }
}
#[test]
fn start() {
    counts(START, &[20, 400, 8902, 197281, 4865609])
}
#[test]
fn kiwipete() {
    counts(KIWI, &[48, 2039, 97862, 4085603])
}
#[test]
fn endgame_en_passant() {
    counts(
        "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
        &[14, 191, 2812, 43238, 674624],
    );
    counts("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", &[7]);
    counts("4k3/8/8/r4pPK/8/8/8/8 w - f6 0 2", &[4]);
}
#[test]
fn promotions() {
    counts(
        "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",
        &[44, 1486, 62379, 2103487],
    );
    for fen in ["4k3/P7/8/8/8/8/8/4K3 w - -", "4k3/8/8/8/8/8/p7/4K3 b - -"] {
        counts(fen, &[9])
    }
}
#[test]
fn special_move_state() {
    for (fen, uci, result) in [
        (
            "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2",
            "e5d6",
            "4k3/8/3P4/8/8/8/8/4K3 b - - 0 2",
        ),
        (
            "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 7 19",
            "e8c8",
            "2kr3r/8/8/8/8/8/8/R3K2R w KQ - 8 20",
        ),
        (
            "4k3/8/8/8/8/8/p7/4K3 b - - 0 1",
            "a2a1n",
            "4k3/8/8/8/8/8/8/n3K3 w - - 0 2",
        ),
        (
            START,
            "e2e4",
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
        ),
    ] {
        let mut board = Board::from_fen(fen).unwrap();
        let mut selected = None;
        board.legal_moves(|m| {
            if m.uci() == uci {
                selected = Some(m)
            }
        });
        let undo = board.make_move(selected.unwrap());
        assert_eq!(board.to_fen(), result);
        board.unmake_move(undo);
        assert_eq!(board.to_fen(), fen);
    }
}
#[test]
fn illegal_moves() {
    for (fen, forbidden) in [
        ("4k3/8/8/r4pPK/8/8/8/8 w - f6", "g5f6"),
        ("k4r2/8/8/8/8/8/8/4K2R w K -", "e1g1"),
    ] {
        Board::from_fen(fen)
            .unwrap()
            .legal_moves(|m| assert_ne!(m.uci(), forbidden));
    }
}
#[test]
fn validation() {
    assert!(perft_bench("8/8/8/8/8/8/8/8 w - -", 1).is_err());
    assert!(perft_bench(START, 7).is_err());
    assert!(search_best_move(START, 1).unwrap().is_some());
    assert_eq!(
        Board::from_fen(KIWI).unwrap().to_fen(),
        format!("{KIWI} 0 1")
    );
}
