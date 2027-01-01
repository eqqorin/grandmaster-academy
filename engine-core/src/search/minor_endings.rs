//! Minor-piece endings. A bishop guarding the promotion square can
//! hold a distant passer without chasing it with the king.
use super::{Board, B, N, P, Q, R};
use crate::movegen::{attacks, pop};

const FILE_A: u64 = 0x0101_0101_0101_0101;
const FILE_H: u64 = FILE_A << 7;
const COVER: i32 = 48;
const RESERVE: i32 = 16;

#[inline(always)]
fn no_majors(b: &Board) -> bool {
    let [white, black] = &b.pieces;
    white[R] | white[Q] | black[R] | black[Q] == 0
}

#[inline(always)]
pub(super) fn applies(b: &Board) -> bool {
    no_majors(b) && b.pieces[0][B] | b.pieces[1][B] != 0
}

#[inline]
fn value(b: &Board, side: usize) -> i32 {
    let us = &b.pieces[side];
    let them = &b.pieces[1 - side];
    // Keeping a second pawn gives the side up a piece another chance
    // to promote if it has to trade one pawn to stop counterplay.
    let extra = (us[B] | us[N]).count_ones() > (them[B] | them[N]).count_ones();
    let mut total = if extra && us[P].count_ones() >= 2 {
        RESERVE
    } else {
        0
    };
    if us[B] == 0 {
        return total;
    }
    let occupied = b.occupied();
    let mut runners = them[P]
        & if side == 0 {
            0x00ff_ff00
        } else {
            0x00ff_ff00_0000_0000
        };
    while runners != 0 {
        let sq = pop(&mut runners);
        let file = sq % 8;
        let ahead = if side == 0 {
            (1u64 << sq) - 1
        } else {
            u64::MAX << (sq + 1)
        };
        let path = (FILE_A << file) & ahead;
        let adjacent = ((path & !FILE_H) << 1) | ((path & !FILE_A) >> 1);
        if path & occupied != 0 || adjacent & us[P] != 0 {
            continue;
        }
        // Reverse the diagonal from the promotion square. Only the
        // first blocker on each ray can be a defending bishop.
        let target = 56 * side + file;
        if attacks(B, target, occupied) & us[B] != 0 {
            total += COVER;
        }
    }
    total
}

#[inline]
pub(super) fn adjustment(b: &Board) -> i32 {
    // A promotion can introduce a major piece below the root.
    if !no_majors(b) {
        return 0;
    }
    value(b, b.side) - value(b, 1 - b.side)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bishop_cover_is_symmetric_and_requires_a_clear_diagonal() -> Result<(), &'static str> {
        for (fen, score) in [
            ("8/2N2b1p/2p5/5k2/3B4/p4K1P/6P1/8 b - - 5 48", -64),
            ("8/6p1/P4k1p/3b4/5K2/2P5/2n2B1P/8 w - - 5 48", -64),
            ("4k3/8/8/3B4/8/8/7p/4K3 w - - 0 1", 48),
            ("4k3/8/8/3B4/8/5N2/7p/4K3 w - - 0 1", 0),
            ("4k3/8/8/3B4/8/7p/6P1/4K3 w - - 0 1", 0),
            ("4k3/8/8/3B4/8/7p/7N/4K3 w - - 0 1", 0),
            ("4k3/8/8/3B4/7p/8/8/4K3 w - - 0 1", 0),
            ("4k3/8/8/3B4/8/7p/P7/4K3 w - - 0 1", 48),
        ] {
            let board = Board::from_fen(fen)?;
            assert!(applies(&board));
            assert_eq!(adjustment(&board), score, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn pawn_reserve_needs_a_piece_advantage_and_two_pawns() -> Result<(), &'static str> {
        for (fen, score) in [
            ("6k1/8/8/8/3B4/8/5PP1/6K1 w - - 0 1", 16),
            ("6k1/8/8/8/3B4/8/6P1/6K1 w - - 0 1", 0),
            ("6k1/3n4/8/8/3B4/8/5PP1/6K1 w - - 0 1", 0),
            ("6k1/8/8/8/3B4/8/5PP1/q5K1 w - - 0 1", 0),
        ] {
            let board = Board::from_fen(fen)?;
            assert_eq!(adjustment(&board), score, "{fen}");
        }
        Ok(())
    }
}
