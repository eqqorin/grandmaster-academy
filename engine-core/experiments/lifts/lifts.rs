//! Rook coordination with an advanced queen. The masks are tactical hints.
//! Neither a legal second move nor a safe transfer square is assumed.
use super::*;
use crate::movegen::{attacks, pop};

#[inline]
fn supports(us: usize, rook: usize, queens: u64, king: usize, occ: u64) -> bool {
    let rank = (rook ^ (56 * us)) / 8;
    if !(2..=5).contains(&rank) {
        return false;
    }
    let mut targets = queens;
    while targets != 0 {
        let q = pop(&mut targets);
        let qrank = (q ^ (56 * us)) / 8;
        if qrank < 4
            || rank >= qrank
            || (q % 8).abs_diff(king % 8) > 2
            || (q / 8).abs_diff(king / 8) > 2
        {
            continue;
        }
        // Include a direct battery as well as a one-turn transfer along the rank.
        let pivot = (rook & 56) | (q & 7);
        let bit = 1u64 << pivot;
        if attacks(R, q, occ) & bit != 0
            && (pivot == rook || (occ & bit == 0 && attacks(R, rook, occ) & bit != 0))
        {
            return true;
        }
    }
    false
}

#[inline]
#[allow(dead_code)]
pub(super) fn develops(b: &Board, mv: Move) -> bool {
    let us = b.side;
    let queens = b.pieces[us][Q];
    if mv.kind != R || queens == 0 || (mv.from ^ (56 * us)) / 8 > 1 {
        return false;
    }
    let occ = ((b.occ[0] | b.occ[1]) & !(1u64 << mv.from)) | (1u64 << mv.to);
    let king = b.pieces[1 - us][K].trailing_zeros() as usize;
    supports(us, mv.to, queens, king, occ)
}

#[inline]
#[allow(dead_code)]
pub(super) fn active(b: &Board, us: usize) -> bool {
    let queens = b.pieces[us][Q];
    let mut rooks = b.pieces[us][R] & 0x0000_ffff_ffff_0000;
    if queens == 0 || rooks == 0 {
        return false;
    }
    let king = b.pieces[1 - us][K].trailing_zeros() as usize;
    let occ = b.occ[0] | b.occ[1];
    while rooks != 0 {
        if supports(us, pop(&mut rooks), queens, king, occ) {
            return true;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lines_and_obstructions() {
        for flip in [0usize, 56] {
            let at = |sq: usize| sq ^ flip;
            let at_bit = |sq: usize| 1u64 << at(sq);
            let open = at_bit(16) | at_bit(46) | at_bit(61);
            let sees = |extra| supports(flip / 56, at(16), at_bit(46), at(61), open | extra);
            assert!(sees(0));
            for block in [17, 21, 22, 30, 38] {
                assert!(!sees(at_bit(block)));
            }
            assert!(!supports(flip / 56, at(16), at_bit(46), at(56), open));
            assert!(supports(
                flip / 56,
                at(22),
                at_bit(46),
                at(61),
                open | at_bit(22)
            ));
        }
    }

    #[test]
    fn mirrored_routes() -> Result<(), &'static str> {
        for (fen, from, to) in [
            ("5k2/8/6Q1/8/8/8/8/R5K1 w - -", 0, 16),
            ("r5k1/8/8/8/8/6q1/8/5K2 b - -", 56, 40),
        ] {
            let mut b = Board::from_fen(fen)?;
            let mv = Move {
                from,
                to,
                kind: R,
                promote: 0,
            };
            assert!(!active(&b, b.side));
            assert!(develops(&b, mv));
            let _ = b.make_move(mv);
            assert!(active(&b, 1 - b.side));
        }
        Ok(())
    }
}
