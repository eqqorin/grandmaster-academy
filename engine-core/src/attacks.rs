//! Bit 0 is a1. Rays extend to the board edge. Trimming the ray beyond
//! the nearest blocker keeps that square in the attack mask.
use crate::board::{B, N, Q, R};

const DIR: [(i32, i32); 8] = [
    (1, 0),
    (-1, 0),
    (0, 1),
    (0, -1),
    (1, 1),
    (-1, 1),
    (1, -1),
    (-1, -1),
];
const KNIGHT: [(i32, i32); 8] = [
    (1, 2),
    (1, -2),
    (-1, 2),
    (-1, -2),
    (2, 1),
    (2, -1),
    (-2, 1),
    (-2, -1),
];
const fn step(i: usize, d: (i32, i32)) -> Option<usize> {
    let x = (i % 8) as i32 + d.0;
    let y = (i / 8) as i32 + d.1;
    if x >= 0 && x < 8 && y >= 0 && y < 8 {
        Some((8 * y + x) as usize)
    } else {
        None
    }
}
const fn jumps(ds: &[(i32, i32)]) -> [u64; 64] {
    let mut table = [0; 64];
    let mut i = 0;
    while i < 64 {
        let mut n = 0;
        while n < ds.len() {
            if let Some(j) = step(i, ds[n]) {
                table[i] |= 1 << j
            }
            n += 1;
        }
        i += 1;
    }
    table
}
pub(crate) static PAWNS: [[u64; 64]; 2] = [jumps(&[(1, 1), (-1, 1)]), jumps(&[(1, -1), (-1, -1)])];
pub(crate) static KINGS: [u64; 64] = jumps(&DIR);
pub(crate) static KNIGHTS: [u64; 64] = jumps(&KNIGHT);
static RAYS: [[u64; 64]; 8] = rays();

/// Squares from which a departing piece could expose a sliding attack.
/// Occupancy deliberately does not narrow this conservative mask.
pub(crate) static KING_LINES: [u64; 64] = king_lines();

const fn king_lines() -> [u64; 64] {
    let mut masks = [0; 64];
    let mut i = 0;
    while i < 64 {
        let mut d = 0;
        while d < 8 {
            masks[i] |= RAYS[d][i];
            d += 1;
        }
        i += 1;
    }
    masks
}

const fn rays() -> [[u64; 64]; 8] {
    let mut rays = [[0; 64]; 8];
    let mut d = 0;
    while d < 8 {
        let mut i = 0;
        while i < 64 {
            let mut j = i;
            while let Some(k) = step(j, DIR[d]) {
                rays[d][i] |= 1 << k;
                j = k
            }
            i += 1;
        }
        d += 1;
    }
    rays
}
#[inline]
pub(crate) fn slides(i: usize, occ: u64, dirs: std::ops::Range<usize>) -> u64 {
    let mut mask = 0;
    for d in dirs {
        let ray = RAYS[d][i];
        let blockers = ray & occ;
        mask |= if blockers == 0 {
            ray
        } else {
            let nearest = if matches!(d, 0 | 2 | 4 | 5) {
                blockers.trailing_zeros()
            } else {
                63 - blockers.leading_zeros()
            };
            ray ^ RAYS[d][nearest as usize]
        }
    }
    mask
}
/// Non-pawn attack mask, including the first blocker.
#[inline(always)]
pub(crate) fn attacks(kind: usize, from: usize, occ: u64) -> u64 {
    match kind {
        N => KNIGHTS[from],
        B => slides(from, occ, 4..8),
        R => slides(from, occ, 0..4),
        Q => slides(from, occ, 0..8),
        _ => KINGS[from],
    }
}

#[cfg(test)]
mod attack_tests {
    use super::*;
    use crate::board::K;

    #[test]
    fn leapers_and_both_pawn_directions_on_every_square() {
        for from in 0usize..64 {
            for to in 0usize..64 {
                let dx = (from % 8).abs_diff(to % 8);
                let dy = (from / 8).abs_diff(to / 8);
                let hits = |mask: u64| mask & (1u64 << to) != 0;
                assert_eq!(hits(attacks(N, from, u64::MAX)), dx * dy == 2);
                assert_eq!(hits(attacks(K, from, 0)), dx.max(dy) == 1);
                assert_eq!(hits(PAWNS[0][from]), dx == 1 && dy == 1 && to > from);
                assert_eq!(hits(PAWNS[1][from]), dx == 1 && dy == 1 && to < from);
            }
        }
    }

    #[test]
    fn every_slider_ray_stops_after_the_first_blocker() {
        for from in 0..64 {
            for kind in [B, R] {
                let dirs = if kind == B { &DIR[4..] } else { &DIR[..4] };
                let walk = |occ| {
                    let mut mask = 0u64;
                    for &dir in dirs {
                        let mut square = from;
                        while let Some(next) = step(square, dir) {
                            mask |= 1 << next;
                            if occ & (1u64 << next) != 0 {
                                break;
                            }
                            square = next;
                        }
                    }
                    mask
                };
                let rays = walk(0);
                let mut subset = 0u64;
                loop {
                    assert_eq!(attacks(kind, from, subset), walk(subset));
                    subset = subset.wrapping_sub(rays) & rays;
                    if subset == 0 {
                        break;
                    }
                }
            }
            let occ = 0x55aa_00ff_8181_aa55;
            assert_eq!(
                attacks(Q, from, occ),
                attacks(R, from, occ) | attacks(B, from, occ)
            );
        }
    }
}
