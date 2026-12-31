//! Per-search estimate of systematic errors in the static score.
//! No entry can provide a cutoff by itself or persist across games.
use super::*;

const SLOTS: usize = 4096;
const SCALE: i32 = 32;
const LIMIT: i32 = 56 * SCALE;

pub(super) struct Correction {
    // Two independent patterns per side. A collision affects an estimate
    // only. The transposition table still requires an exact position key.
    cells: Box<[[i16; 2]]>,
}

impl Default for Correction {
    fn default() -> Self {
        Self {
            cells: vec![[0; 2]; 2 * SLOTS].into_boxed_slice(),
        }
    }
}

fn indices(b: &Board) -> [usize; 2] {
    let kings = b.pieces[0][K].rotate_left(9) ^ b.pieces[1][K].rotate_left(41);
    let key = |x: u64| {
        let mixed = (x ^ x.rotate_left(27)).wrapping_mul(0x9e3779b97f4a7c15);
        b.side * SLOTS + (mixed >> (64 - SLOTS.trailing_zeros())) as usize
    };
    [key(b.pawn_key ^ kings), key(b.key ^ b.pawn_key)]
}

fn eligible(b: &Board, raw: i32) -> bool {
    raw.abs() < 1000 && b.half < 90 && (b.occ[0] | b.occ[1]).count_ones() >= 9
}

impl Correction {
    #[inline]
    pub(super) fn estimate(&self, b: &Board, raw: i32) -> i32 {
        if !eligible(b, raw) {
            return raw;
        }
        let [p, n] = indices(b);
        let bias = i32::from(self.cells[p][0]) + i32::from(self.cells[n][1]);
        raw + bias / (2 * SCALE)
    }

    pub(super) fn learn(&mut self, b: &Board, raw: i32, depth: u8, score: i32, flag: Flag) {
        if depth < 2 || score.abs() >= 1500 || !eligible(b, raw) {
            return;
        }
        let adjusted = self.estimate(b, raw);
        // A lower bound below our estimate and an upper bound above it
        // say nothing about the direction of the error.
        if (flag == Flag::Beta && score <= adjusted) || (flag == Flag::Alpha && score >= adjusted) {
            return;
        }
        let target = ((score - raw) * SCALE).clamp(-LIMIT, LIMIT);
        let rate = i32::from(depth.min(8)) + 1;
        for (column, row) in indices(b).into_iter().enumerate() {
            let cell = &mut self.cells[row][column];
            let current = i32::from(*cell);
            *cell = (current + (target - current) * rate / 32) as i16;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounds_are_directional_bounded_and_side_specific() {
        let mut h = Correction::default();
        let mut b = Board::from_fen("4k3/pp3ppp/8/8/8/8/PP3PPP/4K3 w - - 0 1").unwrap();
        h.learn(&b, 10, 6, 100, Flag::Alpha);
        h.learn(&b, 10, 6, -100, Flag::Beta);
        h.learn(&b, 10, 6, MATE_SCORE - 4, Flag::Exact);
        h.learn(&b, 10, 1, 300, Flag::Exact);
        assert_eq!(h.estimate(&b, 10), 10);
        for _ in 0..100 {
            h.learn(&b, 10, 8, 500, Flag::Beta);
        }
        assert!((60..=66).contains(&h.estimate(&b, 10)));
        assert_eq!(h.estimate(&b, 1000), 1000);
        assert_eq!(h.estimate(&b.null_child(), 10), 10);
        for _ in 0..100 {
            h.learn(&b, 10, 8, -120, Flag::Alpha);
        }
        assert!((-46..=-40).contains(&h.estimate(&b, 10)));
        b.half = 90;
        assert_eq!(h.estimate(&b, 10), 10);
        assert_eq!(Correction::default().estimate(&b, 10), 10);
    }

    #[test]
    fn protects_three_piece_endings() {
        let b = Board::from_fen("4k3/8/8/8/8/8/4P3/4K3 w - - 0 1").unwrap();
        let mut h = Correction::default();
        h.learn(&b, 0, 8, 90, Flag::Exact);
        assert_eq!(h.estimate(&b, 0), 0);
        assert!(h.cells.iter().all(|v| *v == [0, 0]));
    }
}
