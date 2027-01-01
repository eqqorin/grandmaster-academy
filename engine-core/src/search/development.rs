//! Opening tempo in the classical search. No opening book or move list is
//! consulted. The two sides are evaluated against the same relative ranks.
use super::{Board, B, K, N, Q, R};

const MINOR: i32 = 32;
const CENTRAL_KING: i32 = 16;

#[inline(always)]
const fn home(side: usize) -> u64 {
    0xff << (side * 56)
}

#[inline(always)]
fn waiting(b: &Board, side: usize) -> u64 {
    let us = &b.pieces[side];
    (us[B] | us[N]) & home(side)
}

#[inline]
pub(super) fn applies(root: &Board) -> bool {
    root.rights != 0
        && root.occupied().count_ones() >= 24
        && (0..2).all(|side| root.pieces[side][Q] != 0 && root.pieces[side][R].count_ones() == 2)
        && waiting(root, 0) | waiting(root, 1) != 0
}

#[inline(always)]
fn cost(b: &Board, side: usize) -> i32 {
    if b.pieces[1 - side][Q] == 0 {
        return 0;
    }
    let central = b.pieces[side][K] & home(side) & 0x1800_0000_0000_0018 != 0;
    MINOR * waiting(b, side).count_ones() as i32 + CENTRAL_KING * i32::from(central)
}

#[inline(always)]
pub(super) fn adjustment(b: &Board) -> i32 {
    cost(b, 1 - b.side) - cost(b, b.side)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn development_is_relative_and_color_symmetric() -> Result<(), &'static str> {
        for (fen, score) in [
            (
                "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
                0,
            ),
            (
                "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1",
                -32,
            ),
            (
                "rnbqkb1r/pppppppp/5n2/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 1 2",
                -32,
            ),
            (
                "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 2",
                32,
            ),
            (
                "r1bqk2r/1p1pnpb1/p1n1p1pp/2p5/P1B1P3/2NP1N2/1PP2PPP/R1BQR1K1 w kq - 0 9",
                16,
            ),
        ] {
            let b = Board::from_fen(fen)?;
            assert!(applies(&b));
            assert_eq!(adjustment(&b), score, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn require_opening_material_and_a_home_rank_minor() -> Result<(), &'static str> {
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b - - 1 1",
            "rnb1kbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1",
            "rnbqkbn1/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQq - 1 1",
            "r2qk2r/pppppppp/2n2n2/8/8/2N2N2/PPPPPPPP/R2QK2R w KQkq - 1 8",
            "r1bqk2r/8/8/8/8/8/8/R2QK2R w KQkq - 0 1",
        ] {
            assert!(!applies(&Board::from_fen(fen)?), "{fen}");
        }
        let exchanged =
            Board::from_fen("rnb1kbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNB1KB1R b KQkq - 1 1")?;
        assert_eq!(adjustment(&exchanged), 0);
        Ok(())
    }
}
