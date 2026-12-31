//! cargo run --release --example divide -- DEPTH "FEN"
use gma_engine::{Board, Move};
use std::env;

// 15 non-kings at up to 27 destinations, 8 king moves, 2 castles.
const MAX_MOVES: usize = 15 * 27 + 10;

fn divide(board: &mut Board, depth: u8) -> Result<[(Option<Move>, u64); MAX_MOVES], &'static str> {
    let remaining = depth.checked_sub(1).ok_or("Depth must be positive")?;
    let root = *board;
    let mut rows = [(None, 0); MAX_MOVES];
    let mut index = 0;
    board.legal_moves(|mv| {
        let mut child = root;
        let _ = child.make_move(mv);
        rows[index] = (Some(mv), child.perft(remaining));
        index += 1;
    });
    Ok(rows)
}

fn main() -> Result<(), &'static str> {
    let usage = "Expected depth 1 through 6 and one quoted FEN";
    let mut args = env::args().skip(1);
    let depth = args.next().ok_or(usage)?.parse::<u8>().map_err(|_| usage)?;
    let mut board = Board::from_fen(&args.next().ok_or(usage)?)?;
    if !(1..=6).contains(&depth) || args.next().is_some() {
        return Err(usage);
    }
    let mut total = 0;
    // Format after the traversal to keep allocation out of generation.
    for (mv, nodes) in divide(&mut board, depth)? {
        let Some(mv) = mv else { break };
        println!("{}: {nodes}", mv.uci());
        total += nodes;
    }
    println!("Nodes searched: {total}");
    Ok(())
}

#[test]
fn pinned_en_passant_and_single_ply() -> Result<(), &'static str> {
    let mut board = Board::from_fen("4k3/8/8/r4pPK/8/8/8/8 w - f6 0 2")?;
    let root = board;
    assert!(divide(&mut board, 0).is_err());
    let moves = divide(&mut board, 1)?;
    let mut count = 0;
    for (mv, nodes) in moves {
        if let Some(mv) = mv {
            assert!(!mv.matches_uci("g5f6"));
            assert_eq!(nodes, 1);
            count += 1;
        }
    }
    assert_eq!(count, 4);
    assert_eq!(board, root);
    Ok(())
}
