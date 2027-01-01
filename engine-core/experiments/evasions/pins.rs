//! Estimate the cost of sheltering a king with a pinned piece.
//! This is evaluation only. Legal move generation remains authoritative.
use crate::{
    board::*,
    movegen::{attacks, pop},
};

#[inline]
fn blockers(b: &Board, c: usize) -> u64 {
    let king = b.pieces[c][K].trailing_zeros() as usize;
    let them = &b.pieces[1 - c];
    let occ = b.occ[0] | b.occ[1];
    let mut pinned = 0;
    for slider in [B, R] {
        // Look through friendly pieces, stopping at the first enemy on each ray.
        let mut pinners = attacks(slider, king, b.occ[1 - c]) & (them[slider] | them[Q]);
        if pinners != 0 {
            let near = attacks(slider, king, occ) & b.occ[c];
            while pinners != 0 {
                pinned |= near & attacks(slider, pop(&mut pinners), occ);
            }
        }
    }
    pinned
}

#[inline]
fn cost(b: &Board, c: usize, pawns: u64) -> i32 {
    let mask = blockers(b, c);
    if mask == 0 {
        return 0;
    }
    let men = b.pieces[c];
    8 * mask.count_ones() as i32
        + 14 * (mask & (men[N] | men[B])).count_ones() as i32
        + 22 * (mask & (men[R] | men[Q])).count_ones() as i32
        + 18 * (mask & pawns).count_ones() as i32
}

pub(super) fn adjust(b: &Board, pawns: [u64; 2]) -> i32 {
    (cost(b, 1 - b.side, pawns[b.side]) - cost(b, b.side, pawns[1 - b.side])).clamp(-90, 90)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pins_need_exactly_one_blocker() -> Result<(), &'static str> {
        for (fen, mask) in [
            ("4r2k/8/8/8/8/8/4N3/4K3 w - -", 1u64 << 12),
            ("4r2k/8/8/8/8/4P3/4N3/4K3 w - -", 0),
            ("4r2k/8/8/8/4p3/8/4N3/4K3 w - -", 0),
            (
                "4r2k/8/8/8/1b6/2N5/4B3/4K3 w - -",
                (1u64 << 18) | (1u64 << 12),
            ),
            ("4q2k/8/8/8/8/8/4B3/4K3 w - -", 1u64 << 12),
            ("4q2k/8/8/8/8/8/5B2/4K3 w - -", 0),
        ] {
            let b = Board::from_fen(fen)?;
            assert_eq!(blockers(&b, 0), mask, "{fen}");
        }
        Ok(())
    }
}
