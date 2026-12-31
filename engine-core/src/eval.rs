//! White-relative, linear feature extraction shared by search and the Texel tuner.
//! PeSTO seeds by Ronald Friederich, https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function
use crate::{
    board::*,
    movegen::{attacks, pop},
};

pub const MAX_PHASE: i32 = 24;
const PHASE: [i32; 6] = [0, 1, 1, 2, 4, 0];
const FILE_A: u64 = 0x0101010101010101;
const FILE_H: u64 = FILE_A << 7;

// Stable tuner ABI. Skip constant king material and impossible pawn PST rows.
pub const MATERIAL: usize = 0;
pub const PST: usize = MATERIAL + 5;
pub const PASSED: usize = PST + 48 + 5 * 64;
pub const PROTECTED: usize = PASSED + 6;
pub const CONNECTED: usize = PROTECTED + 1;
pub const BLOCKED: usize = CONNECTED + 1;
pub const ISOLATED: usize = BLOCKED + 1;
pub const DOUBLED: usize = ISOLATED + 1;
pub const BACKWARD: usize = DOUBLED + 1;
pub const SHIELD_GAP: usize = BACKWARD + 1;
pub const STORM: usize = SHIELD_GAP + 1;
pub const MOBILITY: usize = STORM + 1;
pub const BISHOP_PAIR: usize = MOBILITY + 4;
pub const OUTPOST: usize = BISHOP_PAIR + 1;
pub const OPEN: usize = OUTPOST + 1;
pub const SEMI_OPEN: usize = OPEN + 1;
pub const SEVENTH: usize = SEMI_OPEN + 1;
pub const RING: usize = SEVENTH + 1;
pub const DANGER: usize = RING + 4;
pub const HANGING: usize = DANGER + 1;
pub const PAWN_THREAT: usize = HANGING + 1;
pub const MINOR_THREAT: usize = PAWN_THREAT + 1;
pub const KING_SUPPORT: usize = MINOR_THREAT + 1;
pub const KING_BLOCKADE: usize = KING_SUPPORT + 1;
pub const COORDINATION: usize = KING_BLOCKADE + 1;
pub const COUNT: usize = COORDINATION + 1;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Weight {
    pub mg: i32,
    pub eg: i32,
}
impl Weight {
    pub const fn new(mg: i32, eg: i32) -> Self {
        Self { mg, eg }
    }
    #[inline]
    fn add(&mut self, w: Self, n: i32) {
        self.mg += n * w.mg;
        self.eg += n * w.eg;
    }
    fn tapered(self, phase: i32) -> i32 {
        (self.mg * phase + self.eg * (MAX_PHASE - phase)) / MAX_PHASE
    }
}

#[derive(Clone)]
pub struct EvalParams {
    pub weights: [Weight; COUNT],
}

const fn pst(kind: usize, sq: usize) -> usize {
    if kind == P {
        PST + sq - 8
    } else {
        PST + 48 + (kind - 1) * 64 + sq
    }
}

pub const fn seed() -> EvalParams {
    let mut w = [Weight::new(0, 0); COUNT];
    let material = [(82, 94), (337, 281), (365, 297), (477, 512), (1025, 936)];
    let mut k = 0;
    while k < 6 {
        if k != K {
            w[MATERIAL + k] = Weight::new(material[k].0, material[k].1);
        }
        let mut i = if k == P { 8 } else { 0 };
        while i < if k == P { 56 } else { 64 } {
            w[pst(k, i)] = Weight::new(MG_PST[k][i] as i32, EG_PST[k][i] as i32);
            i += 1;
        }
        k += 1;
    }
    // Ranks 2..7. Existing PeSTO pawn tables already reward advancement.
    let bonuses = [(1, 3), (3, 6), (7, 12), (13, 23), (23, 39), (36, 61)];
    let mut i = 0;
    while i < 6 {
        w[PASSED + i] = Weight::new(bonuses[i].0, bonuses[i].1);
        i += 1;
    }
    w[PROTECTED] = Weight::new(8, 13);
    w[CONNECTED] = Weight::new(6, 11);
    w[BLOCKED] = Weight::new(-8, -16);
    w[ISOLATED] = Weight::new(-10, -13);
    w[DOUBLED] = Weight::new(-10, -16);
    w[BACKWARD] = Weight::new(-9, -11);
    w[SHIELD_GAP] = Weight::new(-8, -1);
    w[STORM] = Weight::new(-6, -1);
    w[MOBILITY] = Weight::new(4, 4);
    w[MOBILITY + 1] = Weight::new(4, 4);
    w[MOBILITY + 2] = Weight::new(2, 3);
    w[MOBILITY + 3] = Weight::new(1, 2);
    w[BISHOP_PAIR] = Weight::new(28, 44);
    w[OUTPOST] = Weight::new(21, 11);
    w[OPEN] = Weight::new(19, 11);
    w[SEMI_OPEN] = Weight::new(10, 6);
    w[SEVENTH] = Weight::new(15, 24);
    w[RING] = Weight::new(3, 1);
    w[RING + 1] = Weight::new(3, 1);
    w[RING + 2] = Weight::new(4, 1);
    w[RING + 3] = Weight::new(6, 2);
    w[DANGER] = Weight::new(3, 0);
    w[HANGING] = Weight::new(26, 32);
    w[PAWN_THREAT] = Weight::new(38, 32);
    w[MINOR_THREAT] = Weight::new(28, 18);
    w[KING_SUPPORT] = Weight::new(0, 2);
    w[KING_BLOCKADE] = Weight::new(0, 3);
    w[COORDINATION] = Weight::new(12, 0);
    EvalParams { weights: w }
}

// Replace this compile-time constant with the tuner's validated output.
include!("params.rs");

#[inline]
fn forward(mask: u64, c: usize) -> u64 {
    if c == 0 {
        mask << 8
    } else {
        mask >> 8
    }
}
#[inline]
fn adjacent(mask: u64) -> u64 {
    ((mask & !FILE_A) >> 1) | ((mask & !FILE_H) << 1)
}
#[inline]
fn ahead(sq: usize, c: usize) -> u64 {
    if c == 0 {
        (!0u64 << (sq & 56)) << 8
    } else {
        (!0u64 >> (56 - (sq & 56))) >> 8
    }
}
#[inline]
fn relative(sq: usize, c: usize) -> usize {
    sq ^ (56 * c)
}
#[inline]
fn sign(c: usize) -> i32 {
    1 - 2 * c as i32
}

#[derive(Clone, Copy, Default)]
struct Pawns {
    attacks: [u64; 2],
    passers: [u64; 2],
}

fn pawn_features(b: &Board, emit: &mut impl FnMut(usize, i32)) -> Pawns {
    let mut info = Pawns::default();
    for c in 0..2 {
        info.attacks[c] = adjacent(forward(b.pieces[c][P], c));
    }
    for c in 0..2 {
        let us = b.pieces[c][P];
        let them = b.pieces[1 - c][P];
        let s = sign(c);
        let mut pieces = us;
        emit(MATERIAL + P, s * us.count_ones() as i32);
        while pieces != 0 {
            let sq = pop(&mut pieces);
            let bit = 1u64 << sq;
            let file = FILE_A << (sq % 8);
            let neighbors = adjacent(file);
            let front = ahead(sq, c);
            let rank = relative(sq, c) / 8;
            emit(pst(P, relative(sq, c) ^ 56), s);
            if us & neighbors == 0 {
                emit(ISOLATED, s);
            } else if us & neighbors & !front == 0
                && forward(bit, c) & info.attacks[1 - c] != 0
                && forward(bit, c) & (us | them) == 0
            {
                // No current or potential adjacent support for the advance.
                emit(BACKWARD, s);
            }
            if us & file & front != 0 {
                emit(DOUBLED, s); // one penalty per trailing pawn
            } else if them & (neighbors | file) & front == 0 {
                info.passers[c] |= bit;
                emit(PASSED + rank - 1, s);
                if info.attacks[c] & bit != 0 {
                    emit(PROTECTED, s);
                }
                if adjacent(bit | forward(bit, c) | forward(bit, 1 - c)) & us != 0 {
                    emit(CONNECTED, s);
                }
            }
        }
    }
    info
}

// Fixed nonlinear basis, scaled by an independently tunable MG/EG pair.
// Repeated hits contribute progressively more. Saturate in promoted positions.
const DANGER_TABLE: [i32; 33] = {
    let mut curve = [0; 33];
    let mut i = 0;
    while i < 33 {
        curve[i] = ((i * i + 8) / 16) as i32;
        i += 1;
    }
    curve
};

#[inline]
fn distance(a: usize, b: usize) -> i32 {
    (a % 8).abs_diff(b % 8).max((a / 8).abs_diff(b / 8)) as i32
}

fn activity(b: &Board, p: Pawns, emit: &mut impl FnMut(usize, i32)) -> i32 {
    let occ = b.occ[0] | b.occ[1];
    let mut phase = 0;
    let mut control = p.attacks;
    let mut minor = [0; 2];
    for c in 0..2 {
        let s = sign(c);
        let us = &b.pieces[c];
        let them = &b.pieces[1 - c];
        let king = us[K].trailing_zeros() as usize;
        let target = them[K].trailing_zeros() as usize;
        let ring = attacks(K, target, occ) | them[K];
        let safe = !(b.occ[c] | p.attacks[1 - c]);
        control[c] |= attacks(K, king, occ);
        // Evaluate the race to the next square, not just the pawn's rank.
        // This must stay outside the pawn cache because kings can move.
        let mut runners = p.passers[c];
        while runners != 0 {
            let sq = pop(&mut runners);
            let advance = (relative(sq, c) / 8).saturating_sub(2) as i32;
            let next = if c == 0 { sq + 8 } else { sq - 8 };
            emit(KING_SUPPORT, s * advance * (3 - distance(king, next)));
            emit(KING_BLOCKADE, s * advance * (distance(target, next) - 3));
        }
        // Blockades, king shelter and storms depend on non-pawn placement.
        emit(
            BLOCKED,
            s * (forward(p.passers[c], c) & occ).count_ones() as i32,
        );
        if relative(king, c) / 8 <= 1 && matches!(king%8,0..=2|5..=7) {
            let anchor = king.clamp((king & 56) + 1, (king & 56) + 6);
            let first = forward((1 << anchor) | adjacent(1 << anchor), c);
            let second = forward(first, c);
            let third = forward(second, c);
            let missing = first & !us[P];
            let holes = missing.count_ones() + (forward(missing, c) & !us[P]).count_ones();
            emit(SHIELD_GAP, s * holes as i32);
            let storm = 3 * (them[P] & first).count_ones()
                + 2 * (them[P] & second).count_ones()
                + (them[P] & third).count_ones();
            emit(STORM, s * storm as i32);
        }
        if us[B].count_ones() >= 2 {
            emit(BISHOP_PAIR, s);
        }
        let mut pressure = 0;
        let mut attackers = 0;
        for kind in N..=K {
            let mut pieces = us[kind];
            if kind != K {
                emit(MATERIAL + kind, s * pieces.count_ones() as i32);
            }
            phase += PHASE[kind] * pieces.count_ones() as i32;
            let mut mobility = 0;
            let mut hits = 0;
            while pieces != 0 {
                let sq = pop(&mut pieces);
                let rel = relative(sq, c);
                emit(pst(kind, rel ^ 56), s);
                if kind == K {
                    continue;
                }
                let mask = attacks(kind, sq, occ);
                control[c] |= mask;
                if kind == N || kind == B {
                    minor[c] |= mask;
                }
                attackers += i32::from(mask & ring != 0);
                mobility += (mask & safe).count_ones() as i32;
                hits += (mask & ring).count_ones() as i32;
                let file = FILE_A << (sq % 8);
                if kind == N
                    && (3..=5).contains(&(rel / 8))
                    && p.attacks[c] & (1 << sq) != 0
                    && them[P] & adjacent(file) & ahead(sq, c) == 0
                {
                    emit(OUTPOST, s);
                }
                if kind == R {
                    if file & us[P] == 0 {
                        emit(if file & them[P] == 0 { OPEN } else { SEMI_OPEN }, s);
                    }
                    if rel / 8 == 6 {
                        emit(SEVENTH, s);
                    }
                }
            }
            if kind != K {
                emit(MOBILITY + kind - N, s * mobility);
                emit(RING + kind - N, s * hits);
                pressure += hits * [2, 2, 3, 5][kind - N];
            }
        }
        emit(DANGER, s * DANGER_TABLE[pressure.min(32) as usize]);
        if us[Q] != 0 && attackers > 1 {
            emit(COORDINATION, s * (attackers - 1));
        }
    }
    for c in 0..2 {
        let s = sign(c);
        let them = &b.pieces[1 - c];
        let heavy = them[R] | them[Q];
        let targets = them[N] | them[B] | heavy;
        let loose = targets & control[c] & !control[1 - c];
        emit(HANGING, s * loose.count_ones() as i32);
        emit(
            PAWN_THREAT,
            s * (p.attacks[c] & targets).count_ones() as i32,
        );
        emit(MINOR_THREAT, s * (minor[c] & heavy).count_ones() as i32);
    }
    phase.min(MAX_PHASE)
}

#[derive(Clone, Copy, Default)]
struct PawnEntry {
    key: u64,
    score: Weight,
    info: Pawns,
    valid: bool,
}
const SLOTS: usize = 4096;
/// Fixed per-search cache, always bound to the compiled weights.
pub struct Evaluator {
    cache: Box<[PawnEntry]>,
}
impl Default for Evaluator {
    fn default() -> Self {
        Self {
            cache: vec![PawnEntry::default(); SLOTS].into_boxed_slice(),
        }
    }
}
impl Evaluator {
    pub fn evaluate(&mut self, b: &Board) -> i32 {
        let entry = &mut self.cache[b.pawn_key as usize & (SLOTS - 1)];
        if !entry.valid || entry.key != b.pawn_key {
            let mut score = Weight::default();
            let info = pawn_features(b, &mut |i, n| score.add(PARAMS.weights[i], n));
            *entry = PawnEntry {
                key: b.pawn_key,
                score,
                info,
                valid: true,
            };
        }
        let mut score = entry.score;
        let phase = activity(b, entry.info, &mut |i, n| score.add(PARAMS.weights[i], n));
        sign(b.side) * score.tapered(phase).clamp(-28000, 28000)
    }
}

/// Uncached path for callers testing a different parameter set.
pub fn evaluate_with(b: &Board, params: &EvalParams) -> i32 {
    let mut score = Weight::default();
    let mut emit = |i: usize, n| score.add(params.weights[i], n);
    let pawns = pawn_features(b, &mut emit);
    let phase = activity(b, pawns, &mut emit);
    sign(b.side) * score.tapered(phase).clamp(-28000, 28000)
}
pub fn evaluate(b: &Board) -> i32 {
    evaluate_with(b, &PARAMS)
}

/// Net safety (shelter, storms, ring and danger), pawn structure and
/// safe mobility. Reuse the tuner's exact features and taper per position.
pub(crate) fn coaching_terms(b: &Board, side: usize) -> [i32; 3] {
    let mut terms = [Weight::default(); 3];
    let mut emit = |i: usize, n| {
        let term = if (SHIELD_GAP..MOBILITY).contains(&i)
            || (RING..=DANGER).contains(&i)
            || i == COORDINATION
        {
            0
        } else if (PASSED..SHIELD_GAP).contains(&i) || matches!(i, KING_SUPPORT | KING_BLOCKADE) {
            1
        } else if (MOBILITY..BISHOP_PAIR).contains(&i) {
            2
        } else {
            return;
        };
        terms[term].add(PARAMS.weights[i], n);
    };
    let pawns = pawn_features(b, &mut emit);
    let phase = activity(b, pawns, &mut emit);
    terms.map(|w| sign(side) * w.tapered(phase))
}

/// White-relative coefficients. The trainer never differentiates through
/// integer rounding or a cache populated with previous parameters.
pub fn coefficients(b: &Board) -> ([i16; COUNT], i32) {
    let mut features = [0i16; COUNT];
    let mut emit = |i: usize, n: i32| features[i] += n as i16;
    let pawns = pawn_features(b, &mut emit);
    let phase = activity(b, pawns, &mut emit);
    (features, phase)
}
#[rustfmt::skip]
const MG_PST: [[i16; 64]; 6] = [
    [ // Pawn
          0,   0,   0,   0,   0,   0,   0,   0,
         98, 134,  61,  95,  68, 126,  34, -11,
         -6,   7,  26,  31,  65,  56,  25, -20,
        -14,  13,   6,  21,  23,  12,  17, -23,
        -27,  -2,  -5,  12,  17,   6,  10, -25,
        -26,  -4,  -4, -10,   3,   3,  33, -12,
        -35,  -1, -20, -23, -15,  24,  38, -22,
          0,   0,   0,   0,   0,   0,   0,   0,
    ], [ // Knight
       -167, -89, -34, -49,  61, -97, -15,-107,
        -73, -41,  72,  36,  23,  62,   7, -17,
        -47,  60,  37,  65,  84, 129,  73,  44,
         -9,  17,  19,  53,  37,  69,  18,  22,
        -13,   4,  16,  13,  28,  19,  21,  -8,
        -23,  -9,  12,  10,  19,  17,  25, -16,
        -29, -53, -12,  -3,  -1,  18, -14, -19,
       -105, -21, -58, -33, -17, -28, -19, -23,
    ], [ // Bishop
        -29,   4, -82, -37, -25, -42,   7,  -8,
        -26,  16, -18, -13,  30,  59,  18, -47,
        -16,  37,  43,  40,  35,  50,  37,  -2,
         -4,   5,  19,  50,  37,  37,   7,  -2,
         -6,  13,  13,  26,  34,  12,  10,   4,
          0,  15,  15,  15,  14,  27,  18,  10,
          4,  15,  16,   0,   7,  21,  33,   1,
        -33,  -3, -14, -21, -13, -12, -39, -21,
    ], [ // Rook
         32,  42,  32,  51,  63,   9,  31,  43,
         27,  32,  58,  62,  80,  67,  26,  44,
         -5,  19,  26,  36,  17,  45,  61,  16,
        -24, -11,   7,  26,  24,  35,  -8, -20,
        -36, -26, -12,  -1,   9,  -7,   6, -23,
        -45, -25, -16, -17,   3,   0,  -5, -33,
        -44, -16, -20,  -9,  -1,  11,  -6, -71,
        -19, -13,   1,  17,  16,   7, -37, -26,
    ], [ // Queen
        -28,   0,  29,  12,  59,  44,  43,  45,
        -24, -39,  -5,   1, -16,  57,  28,  54,
        -13, -17,   7,   8,  29,  56,  47,  57,
        -27, -27, -16, -16,  -1,  17,  -2,   1,
         -9, -26,  -9, -10,  -2,  -4,   3,  -3,
        -14,   2, -11,  -2,  -5,   2,  14,   5,
        -35,  -8,  11,   2,   8,  15,  -3,   1,
         -1, -18,  -9,  10, -15, -25, -31, -50,
    ], [ // King
        -65,  23,  16, -15, -56, -34,   2,  13,
         29,  -1, -20,  -7,  -8,  -4, -38, -29,
         -9,  24,   2, -16, -20,   6,  22, -22,
        -17, -20, -12, -27, -30, -25, -14, -36,
        -49,  -1, -27, -39, -46, -44, -33, -51,
        -14, -14, -22, -46, -44, -30, -15, -27,
          1,   7,  -8, -64, -43, -16,   9,   8,
        -15,  36,  12, -54,   8, -28,  24,  14,
    ],
];

#[rustfmt::skip]
const EG_PST: [[i16; 64]; 6] = [
    [ // Pawn
          0,   0,   0,   0,   0,   0,   0,   0,
        178, 173, 158, 134, 147, 132, 165, 187,
         94, 100,  85,  67,  56,  53,  82,  84,
         32,  24,  13,   5,  -2,   4,  17,  17,
         13,   9,  -3,  -7,  -7,  -8,   3,  -1,
          4,   7,  -6,   1,   0,  -5,  -1,  -8,
         13,   8,   8,  10,  13,   0,   2,  -7,
          0,   0,   0,   0,   0,   0,   0,   0,
    ], [ // Knight
        -58, -38, -13, -28, -31, -27, -63, -99,
        -25,  -8, -25,  -2,  -9, -25, -24, -52,
        -24, -20,  10,   9,  -1,  -9, -19, -41,
        -17,   3,  22,  22,  22,  11,   8, -18,
        -18,  -6,  16,  25,  16,  17,   4, -18,
        -23,  -3,  -1,  15,  10,  -3, -20, -22,
        -42, -20, -10,  -5,  -2, -20, -23, -44,
        -29, -51, -23, -15, -22, -18, -50, -64,
    ], [ // Bishop
        -14, -21, -11,  -8,  -7,  -9, -17, -24,
         -8,  -4,   7, -12,  -3, -13,  -4, -14,
          2,  -8,   0,  -1,  -2,   6,   0,   4,
         -3,   9,  12,   9,  14,  10,   3,   2,
         -6,   3,  13,  19,   7,  10,  -3,  -9,
        -12,  -3,   8,  10,  13,   3,  -7, -15,
        -14, -18,  -7,  -1,   4,  -9, -15, -27,
        -23,  -9, -23,  -5,  -9, -16,  -5, -17,
    ], [ // Rook
         13,  10,  18,  15,  12,  12,   8,   5,
         11,  13,  13,  11,  -3,   3,   8,   3,
          7,   7,   7,   5,   4,  -3,  -5,  -3,
          4,   3,  13,   1,   2,   1,  -1,   2,
          3,   5,   8,   4,  -5,  -6,  -8, -11,
         -4,   0,  -5,  -1,  -7, -12,  -8, -16,
         -6,  -6,   0,   2,  -9,  -9, -11,  -3,
         -9,   2,   3,  -1,  -5, -13,   4, -20,
    ], [ // Queen
         -9,  22,  22,  27,  27,  19,  10,  20,
        -17,  20,  32,  41,  58,  25,  30,   0,
        -20,   6,   9,  49,  47,  35,  19,   9,
          3,  22,  24,  45,  57,  40,  57,  36,
        -18,  28,  19,  47,  31,  34,  39,  23,
        -16, -27,  15,   6,   9,  17,  10,   5,
        -22, -23, -30, -16, -16, -23, -36, -32,
        -33, -28, -22, -43,  -5, -32, -20, -41,
    ], [ // King
        -74, -35, -18, -18, -11,  15,   4, -17,
        -12,  17,  14,  17,  17,  38,  23,  11,
         10,  17,  23,  15,  20,  45,  44,  13,
         -8,  22,  24,  27,  26,  33,  26,   3,
        -18,  -4,  21,  24,  27,  23,   9, -11,
        -19,  -3,  11,  21,  23,  16,   7,  -9,
        -27, -11,   4,  13,  14,   4,  -5, -17,
        -53, -34, -21, -11, -28, -14, -24, -43,
    ],
];

#[cfg(test)]
mod tests {
    use super::*;
    fn board(f: &str) -> Board {
        Board::from_fen(f).unwrap()
    }
    fn features(f: &str) -> [i16; COUNT] {
        coefficients(&board(f)).0
    }
    #[test]
    fn perspective_and_phase() {
        let start = board("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -");
        assert_eq!(coefficients(&start).1, 24);
        assert_eq!(evaluate(&start), 0);
        let a = evaluate(&board("4k3/8/8/8/4P3/8/8/4K3 w - -"));
        assert_eq!(a, -evaluate(&board("4k3/8/8/8/4P3/8/8/4K3 b - -")));
        assert_eq!(a, evaluate(&board("4k3/8/8/4p3/8/8/8/4K3 b - -")));
        assert!(
            evaluate(&board("4k3/8/8/8/3K4/8/P7/8 w - -"))
                > evaluate(&board("4k3/8/8/8/8/8/P7/K7 w - -"))
        );
    }
    #[test]
    fn cache_tracks_only_pawns_and_matches_linear_model() {
        let mut cache = Evaluator::default();
        for fen in [
            "6k1/8/3r4/3P4/2P5/8/5PPP/6K1 w - -",
            "6k1/8/r7/3P4/2P5/8/5PPP/4K3 b - -",
            "4k3/8/8/8/8/8/8/4K3 w - -",
        ] {
            let b = board(fen);
            let (x, phase) = coefficients(&b);
            let mut dot = Weight::default();
            for (i, n) in x.into_iter().enumerate() {
                dot.add(PARAMS.weights[i], i32::from(n));
            }
            assert_eq!(cache.evaluate(&b), evaluate(&b));
            assert_eq!(evaluate(&b), sign(b.side) * dot.tapered(phase));
        }
    }
    #[test]
    fn structure_and_shelter() {
        let p = features("4k3/8/3r4/3P4/2P5/8/8/6K1 w - -");
        for id in [PROTECTED, PASSED + 3, BLOCKED] {
            assert_eq!(p[id], 1);
        }
        assert_eq!(p[CONNECTED], 2);
        assert_eq!(p[SHIELD_GAP], 6);
        let p = features("4k3/8/8/8/P7/P7/8/4K3 w - -");
        assert_eq!((p[DOUBLED], p[ISOLATED]), (1, 2));
        let p = features("4k3/8/8/8/2P1p3/8/3P4/4K3 w - -");
        assert_eq!(p[BACKWARD], 1);
        let p = features("4k3/8/8/8/6p1/8/5PPP/6K1 w - -");
        assert_eq!((p[SHIELD_GAP], p[STORM]), (0, 1));
    }
    #[test]
    fn distinguishes_threats_from_loose_pieces() {
        // The pawn attacks d5 in both positions, but only the second
        // knight is defended. A king defender counts as well.
        for (fen, hanging) in [
            ("7k/8/8/3n4/2P5/8/8/7K w - -", 1),
            ("7k/8/4p3/3n4/2P5/8/8/7K w - -", 0),
            ("8/8/4k3/3n4/2P5/8/8/7K w - -", 0),
        ] {
            let x = features(fen);
            assert_eq!(x[HANGING], hanging);
            assert_eq!(x[PAWN_THREAT], 1);
        }
        let fork = features("7k/8/2r1q3/8/3N4/8/8/7K w - -");
        assert_eq!(fork[MINOR_THREAT], 2);
        let attack = features("6k1/8/6Q1/8/2B5/8/8/4K3 b - -");
        assert_eq!(attack[COORDINATION], 1);
    }

    #[test]
    fn passer_race_tracks_both_kings_on_pawn_cache_hits() {
        let supported = board("7k/8/2K5/3P4/8/8/8/8 w - -");
        let stopped = board("8/8/3k4/3P4/8/8/8/K7 w - -");
        assert_eq!(supported.pawn_key, stopped.pawn_key);
        let a = coefficients(&supported).0;
        let b = coefficients(&stopped).0;
        assert!(a[KING_SUPPORT] > b[KING_SUPPORT]);
        assert!(a[KING_BLOCKADE] > b[KING_BLOCKADE]);
        let mut cache = Evaluator::default();
        assert_eq!(cache.evaluate(&supported), evaluate(&supported));
        assert_eq!(cache.evaluate(&stopped), evaluate(&stopped));
        assert_eq!(
            cache.evaluate(&supported),
            -cache.evaluate(&board("8/8/8/8/3p4/2k5/8/7K w - -"))
        );
    }

    #[test]
    fn piece_activity() {
        let a = features("4k3/R6p/8/3N4/2P5/8/8/2B1KB1R w - -");
        for id in [OPEN, SEMI_OPEN, SEVENTH, BISHOP_PAIR, OUTPOST] {
            assert_eq!(a[id], 1);
        }
        let b = features("4k3/R3p2p/8/3N4/2P5/8/8/2B1KB1R w - -");
        assert_eq!(b[OUTPOST], 0);
        let safe = features("4k3/8/8/8/3N4/8/8/4K3 w - -");
        let unsafe_squares = features("4k3/3p4/8/8/3N4/8/8/4K3 w - -");
        assert_eq!(safe[MOBILITY], 8);
        assert_eq!(unsafe_squares[MOBILITY], 6);
        assert!(features("6k1/8/6Q1/8/8/8/8/4K3 w - -")[DANGER] > 0);
    }
}
