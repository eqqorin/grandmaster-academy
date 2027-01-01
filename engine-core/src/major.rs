//! Distance in half-moves to mate for a lone rook or queen. These tables are
//! computed from legal transitions during the build. No runtime initialization.
use crate::board::{Board, K, Q, R};
use crate::Move;

include!("../major_index.rs");
static ROOK: &[u8; SIZE] = include_bytes!(concat!(env!("OUT_DIR"), "/krk.bin"));
static QUEEN: &[u8; SIZE] = include_bytes!(concat!(env!("OUT_DIR"), "/kqk.bin"));

pub(crate) fn supported(b: &Board) -> bool {
    b.rights == 0
        && (b.occ[0] | b.occ[1]).count_ones() == 3
        && (b.pieces[0][Q] | b.pieces[1][Q] | b.pieces[0][R] | b.pieces[1][R]) != 0
}

// Zero means draw. Otherwise the distance is the stored byte minus one.
// A mate on the hundredth half-move takes priority over the clock.
pub(crate) fn probe(b: &Board) -> u8 {
    let strong = usize::from(b.occ[0].count_ones() == 1);
    let us = &b.pieces[strong];
    let defender = b.pieces[1 - strong][K].trailing_zeros() as usize;
    let king = us[K].trailing_zeros() as usize;
    let piece = (us[R] | us[Q]).trailing_zeros() as usize;
    let table = if us[R] != 0 { ROOK } else { QUEEN };
    let value = table[index(defender, king, piece, b.side != strong)];
    if value > 1 && b.half.saturating_add(u32::from(value - 1)) > 100 {
        0
    } else {
        value
    }
}

// On every won entry at least one legal reply decreases the distance by one.
// The winning side chooses the fastest mate and the defender delays it.
pub(crate) fn step(b: &Board, value: u8) -> Option<(Move, Board)> {
    let mut next = None;
    let mut child = *b;
    b.pseudo_moves(|mv| {
        if next.is_some() {
            return;
        }
        let undo = child.make_move(mv);
        if !child.checked(b.side) && supported(&child) && probe(&child) == value - 1 {
            next = Some((mv, child));
        }
        child.unmake_move(undo);
    });
    next
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn eligibility_and_distances() -> Result<(), &'static str> {
        assert_eq!(ROOK.iter().max(), Some(&33));
        assert_eq!(QUEEN.iter().max(), Some(&21));
        for fen in [
            "8/8/8/8/8/8/k7/4K2R w K - 0 1",
            "8/8/8/8/8/8/k7/4K2B w - - 0 1",
            "8/8/8/8/8/8/k6P/4K2R w - - 0 1",
        ] {
            assert!(!supported(&Board::from_fen(fen)?));
        }
        for fen in [
            "7k/8/5K2/8/8/8/8/5Q2 w - - 97 50",
            "5q2/8/8/8/8/5k2/8/7K b - - 97 50",
        ] {
            let b = Board::from_fen(fen)?;
            assert!(supported(&b));
            assert_eq!(probe(&b), 4);
        }
        assert_eq!(
            probe(&Board::from_fen("7k/8/5K2/8/8/8/8/5Q2 w - - 98 50")?),
            0
        );
        assert_eq!(
            probe(&Board::from_fen("7k/6Q1/6K1/8/8/8/8/8 b - - 100 51")?),
            1
        );
        assert_eq!(
            probe(&Board::from_fen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")?),
            0
        );
        Ok(())
    }
}
