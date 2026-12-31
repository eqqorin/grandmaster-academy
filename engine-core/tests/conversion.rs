use gma_engine::{search::search, Board};

// Replay both colors from the queen ending that stalled in self-play,
// plus a rook ending. No external tablebase or book may supply the mate.
#[test]
fn converts_a_lone_major_piece_without_a_fifty_move_draw() {
    for fen in [
        "8/8/2K5/8/8/6Q1/8/7k w - - 19 87",
        "7K/8/6q1/8/8/2k5/8/8 b - - 19 87",
        "8/8/8/8/4K3/8/R7/7k w - - 0 1",
    ] {
        let mut board = Board::from_fen(fen).unwrap();
        let mut history = Vec::<String>::new();
        for _ in 0..50 {
            let root = board.to_fen();
            let past = history.iter().map(String::as_str).collect::<Vec<_>>();
            let result = search(&root, &past, 5, 0).unwrap();
            let Some(uci) = result.best_move else { break };
            let mut found = None;
            board.legal_moves(|mv| {
                if mv.uci() == uci {
                    found = Some(mv)
                }
            });
            let _ = board.make_move(found.unwrap());
            history.push(root);
        }
        assert!(board.in_check() && board.perft(1) == 0, "{fen} {history:?}");
        assert_eq!(history.len() % 2, 1);
    }
}
