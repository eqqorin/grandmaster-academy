//! Geometric exposure, signed from the side to move. Research only.
use super::{Board, K, Q, R};

const fn zones(mut radius: usize) -> [u64; 64] {
    let mut masks = [0; 64];
    if radius > 7 {
        radius = 7;
    }
    let mut i = 0usize;
    while i < 64 {
        let mut j = 0usize;
        while j < 64 {
            if (i % 8usize).abs_diff(j % 8) <= radius && (i / 8usize).abs_diff(j / 8) <= radius {
                masks[i] |= 1u64 << j;
            }
            j += 1;
        }
        i += 1;
    }
    masks
}

const ROOK: [u64; 64] = zones(2);
const QUEEN: [u64; 64] = zones(4);

#[inline]
fn vulnerable(b: &Board, side: usize) -> bool {
    let them = &b.pieces[1 - side];
    let ranks = [0x00ff_ffff, 0xffff_ff00_0000_0000][side];
    let near = them[R] & ranks;
    if near == 0 || them[Q] == 0 {
        return false;
    }
    let king = b.pieces[side][K].trailing_zeros() as usize;
    (king ^ (56 * side)) < 16 && near & ROOK[king] != 0 && them[Q] & QUEEN[king] != 0
}

#[inline]
pub(super) fn adjustment(b: &Board) -> i32 {
    if (b.occ[0] | b.occ[1]).count_ones() < 12 {
        return 0;
    }
    48 * (i32::from(vulnerable(b, 1 - b.side)) - i32::from(vulnerable(b, b.side)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn turn_and_rank_flip() {
        for (fen, answer) in [
            (
                "r6k/1p4p1/p1n5/3p2q1/Pb1P2B1/1P3r2/1BQ2P1P/2R2RK1 w - -",
                -48,
            ),
            (
                "r6k/1p4p1/p1n5/3p2q1/Pb1P2B1/1P3r2/1BQ2P1P/2R2RK1 b - -",
                48,
            ),
            (
                "2r2rk1/1bq2p1p/1p3R2/pB1p2b1/3P2Q1/P1N5/1P4P1/R6K b - -",
                -48,
            ),
            ("r6k/1p4p1/p1n5/3p2q1/Pb1P2B1/1P6/1BQ2P1P/2R2RK1 w - -", 0),
            ("r6k/1p4p1/p1n5/3p4/Pb1P2B1/1P3r2/1BQ2P1P/2R2RK1 w - -", 0),
            ("r6k/1p4p1/p1n3q1/3p4/Pb1P2B1/1P3r2/1BQ2P1P/2R2RK1 w - -", 0),
            ("7k/8/8/6q1/8/5r2/5P1P/6K1 w - -", 0),
        ] {
            let b = Board::from_fen(fen).expect("diagram");
            assert_eq!(adjustment(&b), answer, "{fen}");
        }
    }

    #[test]
    fn band_masks() {
        for i in 0usize..64 {
            for j in 0usize..64 {
                let d = (i % 8usize)
                    .abs_diff(j % 8)
                    .max((i / 8usize).abs_diff(j / 8));
                assert_eq!(ROOK[i] & (1 << j) != 0, d <= 2);
                assert_eq!(QUEEN[i] & (1 << j) != 0, d <= 4);
            }
        }
    }
}
