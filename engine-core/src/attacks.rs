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
/// One complete line split around its origin. Store all four lines for
/// the same square together so a queen lookup reads 64 contiguous bytes.
#[derive(Copy, Clone)]
struct Line {
    lower: u64,
    upper: u64,
}

const fn ray(origin: usize, direction: usize) -> u64 {
    let mut mask = 0;
    let mut sq = origin;
    while let Some(next) = step(sq, DIR[direction]) {
        mask |= 1u64 << next;
        sq = next;
    }
    mask
}

impl Line {
    const fn new(sq: usize, lower: usize, upper: usize) -> Self {
        Self {
            lower: ray(sq, lower),
            upper: ray(sq, upper),
        }
    }

    /// Obstruction difference. Subtract the nearest lower blocker from
    /// the upper blockers. The bits that flip span both nearest blockers,
    /// inclusive. Bit zero is a sentinel when there's no lower blocker.
    /// Wrapping through zero covers the far edge when the upper ray is clear.
    #[inline(always)]
    fn attacks(self, occ: u64) -> u64 {
        let low = (1u64 << 63) >> ((occ & self.lower) | 1).leading_zeros();
        let high = occ & self.upper;
        (high ^ high.wrapping_sub(low)) & (self.lower | self.upper)
    }
}

const fn lines() -> [[Line; 4]; 64] {
    let mut table = [[Line { lower: 0, upper: 0 }; 4]; 64];
    let mut i = 0;
    while i < 64 {
        table[i] = [
            Line::new(i, 1, 0), // rank
            Line::new(i, 3, 2), // file
            Line::new(i, 7, 4), // a1-h8
            Line::new(i, 6, 5), // a8-h1
        ];
        i += 1;
    }
    table
}

static LINES: [[Line; 4]; 64] = lines();

/// Squares from which a departing piece could expose a sliding attack.
/// Occupancy deliberately does not narrow this conservative mask.
pub(crate) static KING_LINES: [u64; 64] = king_lines();

const fn king_lines() -> [u64; 64] {
    let mut masks = [0; 64];
    let mut i = 0;
    while i < 64 {
        let mut d = 0;
        while d < 4 {
            let line = LINES[i][d];
            masks[i] |= line.lower | line.upper;
            d += 1;
        }
        i += 1;
    }
    masks
}

#[inline(always)]
pub(crate) fn rank_attacks(i: usize, occ: u64) -> u64 {
    LINES[i][0].attacks(occ)
}

#[inline(always)]
pub(crate) fn rook_attacks(i: usize, occ: u64) -> u64 {
    rank_attacks(i, occ) | LINES[i][1].attacks(occ)
}

#[inline(always)]
pub(crate) fn bishop_attacks(i: usize, occ: u64) -> u64 {
    LINES[i][2].attacks(occ) | LINES[i][3].attacks(occ)
}

/// Non-pawn attack mask, including the first blocker.
#[inline(always)]
pub(crate) fn attacks(kind: usize, from: usize, occ: u64) -> u64 {
    match kind {
        N => KNIGHTS[from],
        B => bishop_attacks(from, occ),
        R => rook_attacks(from, occ),
        Q => rook_attacks(from, occ) | bishop_attacks(from, occ),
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
                let rank = 0xff << (from & 56);
                let mut subset = 0u64;
                loop {
                    let expected = walk(subset);
                    // Test both an empty origin and an occupied origin, with
                    // every square outside this set of lines also occupied.
                    for occupied in [subset, subset | !rays] {
                        assert_eq!(attacks(kind, from, occupied), expected);
                        if kind == R {
                            assert_eq!(rank_attacks(from, occupied), expected & rank);
                        }
                    }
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
