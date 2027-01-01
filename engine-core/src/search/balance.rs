//! Opening trial. Reward spare pawns and discount pawns stacked on one
//! file. No position, move sequence or opening name enters the score.
use super::{Board, P, Q, R};

pub(super) fn applies(b: &Board) -> bool {
    b.rights != 0
        && b.occupied().count_ones() >= 26
        && b.pieces
            .iter()
            .all(|us| us[Q] != 0 && us[R].count_ones() == 2)
}

/// Fold ranks onto rank one. A tripled file has two excess pawns.
#[inline(always)]
const fn excess(pawns: u64) -> i32 {
    let ranks = pawns | (pawns >> 32);
    let pairs = ranks | (ranks >> 16);
    let files = (pairs | (pairs >> 8)) & 0xff;
    (pawns.count_ones() - files.count_ones()) as i32
}

#[inline(always)]
pub(super) fn adjustment(b: &Board) -> i32 {
    let us = &b.pieces[b.side];
    let them = &b.pieces[1 - b.side];
    if us[Q] == 0 || them[Q] == 0 {
        return 0;
    }
    // Limit the extra material credit to two pawns during exchanges.
    let diff = us[P].count_ones() as i32 - them[P].count_ones() as i32;
    12 * (diff.clamp(-2, 2) + excess(them[P]) - excess(us[P]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_fold_counts_all_excess_pawns() {
        for file in 0..8 {
            for bits in 0u64..256 {
                let mut pawns = 0u64;
                for rank in 0..8 {
                    pawns |= (bits >> rank & 1) << (rank * 8 + file);
                }
                let count = bits.count_ones().saturating_sub(1) as i32;
                assert_eq!(excess(pawns), count);
                assert_eq!(excess(pawns | pawns.rotate_left(4)), 2 * count);
            }
        }
    }

    #[test]
    fn scores_are_relative_and_fade_when_queens_leave() -> Result<(), &'static str> {
        let mut b = Board::from_fen("rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2")?;
        assert!(applies(&b));
        // White has an extra pawn, doubled on d. The terms cancel.
        assert_eq!(adjustment(&b), 0);
        b = Board::from_fen("r1bqkb1r/1pp2ppp/p1p2n2/4N3/4P3/8/PPPP1PPP/RNBQ1RK1 b kq - 0 6")?;
        assert!(applies(&b));
        assert_eq!(adjustment(&b), -24);
        b.side = 0;
        assert_eq!(adjustment(&b), 24);
        let without =
            Board::from_fen("r1b1kb1r/1pp2ppp/p1p2n2/4N3/4P3/8/PPPP1PPP/RNBQ1RK1 b kq - 0 6")?;
        assert!(!applies(&without));
        assert_eq!(adjustment(&without), 0);
        Ok(())
    }

    #[test]
    fn limit_material_credit_and_exclude_late_roots() -> Result<(), &'static str> {
        for fen in [
            "rnbqkbnr/ppp2ppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "rnbqkbnr/ppp3pp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        ] {
            let b = Board::from_fen(fen)?;
            assert!(applies(&b));
            assert_eq!(adjustment(&b), 24);
        }
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1",
            "r1bqk2r/ppp3pp/8/8/8/8/PPPP1PPP/RNBQKB1R w KQkq - 0 1",
            "rnbqkbn1/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQq - 0 1",
        ] {
            assert!(!applies(&Board::from_fen(fen)?));
        }
        Ok(())
    }
}
