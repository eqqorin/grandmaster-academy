//! Coverage and king pressure at quiet leaves. Reuse attack masks already
//! computed for mobility. These are positional indicators, not legal moves.
use super::*;

pub const TERMS: usize = 8;

#[derive(Default, Clone, Copy)]
pub(super) struct Coverage {
    fields: [u64; 6],
    all: u64,
    twice: u64,
    pieces: u64,
}

impl Coverage {
    pub(super) fn add(&mut self, kind: usize, squares: u64) {
        self.twice |= self.all & squares;
        self.all |= squares;
        self.fields[kind] |= squares;
        if (N..=Q).contains(&kind) {
            self.pieces |= squares;
        }
    }

    pub(super) fn init(b: &Board, p: Pawns) -> [Self; 2] {
        std::array::from_fn(|c| {
            let mut a = Coverage::default();
            a.add(P, p.attacks[c]);
            // Pawn attacks arrive as a union. Restore their overlaps.
            let pawns = forward(b.pieces[c][P], c);
            a.twice |= ((pawns & !FILE_A) >> 1) & ((pawns & !FILE_H) << 1);
            a.add(K, attacks(K, b.pieces[c][K].trailing_zeros() as usize, 0));
            a
        })
    }

    fn terms(&self, b: &Board, c: usize, other: &Self) -> [i32; TERMS] {
        let enemy = &b.pieces[1 - c];
        let occ = b.occ[0] | b.occ[1];
        let king = enemy[K].trailing_zeros() as usize;
        let ring = other.fields[K];
        let weak = self.all & (!other.all | (self.twice & !other.twice & !other.fields[P]));
        let space = !b.occ[c] & !other.fields[P];
        let safe = space & (!other.all | (self.twice & !other.twice));
        let flight = ring & !(b.occ[1 - c] | self.all);
        let heavy = enemy[R] | enemy[Q];
        let minor = enemy[N] | enemy[B];
        let checks = (self.fields[N] & attacks(N, king, occ))
            | ((self.fields[B] | self.fields[Q]) & attacks(B, king, occ))
            | ((self.fields[R] | self.fields[Q]) & attacks(R, king, occ));
        let count = |bits: u64| bits.count_ones() as i32;
        [
            count(weak & ring),
            count(checks & safe & !enemy[K]),
            (3 - count(flight)).max(0) * i32::from(b.pieces[c][Q] != 0),
            count(self.pieces & safe & !occ),
            count(self.pieces & space & other.all & !self.twice),
            count(weak & (minor | heavy)),
            count((self.fields[N] | self.fields[B]) & heavy),
            count(
                self.twice
                    & !other.fields[P]
                    & !occ
                    & if c == 0 {
                        0xffffffff00000000
                    } else {
                        0xffffffff
                    },
            ),
        ]
    }
}

fn differences(b: &Board, map: &[Coverage; 2]) -> [i32; TERMS] {
    let us = map[b.side].terms(b, b.side, &map[1 - b.side]);
    let them = map[1 - b.side].terms(b, 1 - b.side, &map[b.side]);
    std::array::from_fn(|i| us[i] - them[i])
}

/// Offline trainer input, from the side-to-move perspective.
pub fn extract(b: &Board) -> (i32, i32, [i32; TERMS]) {
    let mut score = Weight::default();
    let mut emit = |i: usize, n: i32| score.add(PARAMS.weights[i], n);
    let pawns = pawn_features(b, &mut emit);
    let mut map = Coverage::init(b, pawns);
    let phase = activity_with(b, pawns, &mut emit, |c, k, a| map[c].add(k, a));
    (
        sign(b.side) * score.tapered(phase).clamp(-28000, 28000),
        phase,
        differences(b, &map),
    )
}

pub(super) fn adjust(b: &Board, base: i32, phase: i32, map: &[Coverage; 2]) -> i32 {
    if base.abs() > 700 || (b.occ[0] | b.occ[1]).count_ones() < 7 {
        return base;
    }
    let terms = differences(b, map);
    // Adjustments to the existing mobility and king terms, not standalone
    // values. Fitted to quiet-groups with the frozen base evaluator.
    let weights = [
        Weight::new(-6, -8), // weak squares in the king ring
        Weight::new(24, -4), // accessible checks
        Weight::new(4, 0),   // few king flights facing a queen
        Weight::new(-2, 3),  // safe mobility
        Weight::new(-1, -6), // contested mobility
        Weight::new(11, 11), // weak or overloaded pieces
        Weight::new(8, 5),   // attacks by minors on heavy pieces
        Weight::new(5, 4),   // double control in the enemy half
    ];
    let mut result = Weight::default();
    for (w, t) in weights.into_iter().zip(terms) {
        result.add(w, t);
    }
    base + result.tapered(phase).clamp(-90, 90)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pressure_differences_change_sign_with_turn_and_preserve_linear_scores() {
        let mut eval = Evaluator::default();
        for layout in [
            "6k1/5ppp/8/7Q/3B4/8/5PPP/6K1",
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR",
            "4k3/8/4N3/4P3/3P1P2/8/8/4K3",
        ] {
            let white = Board::from_fen(&format!("{layout} w - -")).unwrap();
            let black = Board::from_fen(&format!("{layout} b - -")).unwrap();
            let (cp, phase, x) = extract(&white);
            let (opposite, other_phase, other) = extract(&black);
            assert_eq!((cp, phase, x), (-opposite, other_phase, other.map(|x| -x)));
            assert_eq!(eval.evaluate(&white), cp);
            assert_eq!(eval.search_score(&white), -eval.search_score(&black));
            assert!((eval.search_score(&white) - cp).abs() <= 90);
            if cp.abs() > 700 || (white.occ[0] | white.occ[1]).count_ones() < 7 {
                assert_eq!(eval.search_score(&white), cp);
            }
        }
    }

    #[test]
    fn two_pawns_can_defend_one_square() {
        let b = Board::from_fen("4k3/8/8/8/8/8/3P1P2/4K3 w - -").unwrap();
        let pawns = pawn_features(&b, &mut |_, _| {});
        assert!(Coverage::init(&b, pawns)[0].twice & (1 << 20) != 0);
    }
}
