//! Search-only estimate for pairs of genuine passers. Reuse cached pawn structure,
//! then account for pieces on the current board before applying any premium.
use super::*;

#[inline]
fn lane(b: &Board, c: usize, sq: usize) -> i32 {
    let occupied = b.occ[0] | b.occ[1];
    let file = FILE_A << (sq % 8);
    let path = file & ahead(sq, c);
    let stop = forward(1 << sq, c);
    let rank = relative(sq, c) / 8;
    let mut value = 4 + 7 * (rank as i32 - 1);
    let behind = file & ahead(sq, 1 - c);
    if (b.pieces[c][R] | b.pieces[1 - c][R]) & behind != 0 {
        let first = attacks(R, sq, occupied) & behind;
        if first & b.pieces[c][R] != 0 {
            value += 14;
        }
        if first & b.pieces[1 - c][R] != 0 {
            value -= 9;
        }
    }
    if stop & occupied != 0 {
        return value / 4;
    }
    if path & occupied != 0 {
        return value / 2;
    }
    value
}

#[inline]
fn group(b: &Board, c: usize, mut pawns: u64) -> i32 {
    if pawns.count_ones() < 2 {
        return 0;
    }
    let king = b.pieces[1 - c][K].trailing_zeros() as usize;
    let mut best = 0;
    while pawns != 0 {
        let sq = pop(&mut pawns);
        let bit = 1u64 << sq;
        let files = adjacent(bit);
        // Inspect each pair once in increasing square order. A third passer
        // does not make the middle pawn worth two bonuses.
        let mut partners = pawns & (files | (files << 8) | (files << 16));
        while partners != 0 {
            let other = pop(&mut partners);
            let near = (king % 8)
                .abs_diff(sq % 8)
                .min((king % 8).abs_diff(other % 8));
            let far = near.saturating_sub(1).min(4) as i32;
            let mut value = lane(b, c, sq) + lane(b, c, other);
            if other / 8 == sq / 8 + 2 {
                value = value * 3 / 4;
            }
            if b.pieces[1 - c][K] & forward(bit | (1 << other), c) != 0 {
                value /= 2;
            }
            value += value * far / 10;
            best = best.max(value);
        }
    }
    best.min(110)
}

#[inline]
pub(super) fn adjust(b: &Board, p: Pawns, phase: i32) -> i32 {
    let extra = group(b, 0, p.passers[0]) - group(b, 1, p.passers[1]);
    sign(b.side) * extra * (MAX_PHASE - phase).min(14) / 14
}

#[cfg(test)]
mod tests {
    use super::*;
    fn delta(fen: &str) -> i32 {
        let b = Board::from_fen(fen).expect("valid test diagram");
        let mut evaluator = Evaluator::default();
        evaluator.search_score(&b) - evaluator.evaluate(&b)
    }
    #[test]
    fn passers_and_neighbors() {
        assert_eq!(delta("7k/8/8/8/P6P/8/8/4K3 w - -"), 0);
        assert_eq!(delta("7k/8/2p5/8/PP6/8/8/4K3 w - -"), 0);
        assert_eq!(delta("7k/8/8/P7/P7/8/8/4K3 w - -"), 0);
        assert_eq!(delta("7k/8/8/PP6/8/8/8/4K3 w - -"), 70);
        assert_eq!(delta("7k/8/8/PP6/8/8/8/4K3 b - -"), -70);
        assert_eq!(delta("4k3/8/8/8/pp6/8/8/7K b - -"), 70);
        assert_eq!(delta("k7/8/8/6PP/8/8/8/3K4 w - -"), 70);
        assert!(delta("7k/8/8/PP6/8/8/8/R3K3 w - -") > 70);
        assert!(delta("7k/8/8/PP6/8/8/4K3/r7 w - -") < 70);
        assert!(delta("7k/8/nb6/PP6/8/8/8/4K3 w - -") < 25);
        assert!(delta("8/8/k7/P7/1P6/8/8/4K3 w - -") < 25);
    }
    #[test]
    fn changing_blockade_with_same_pawns() {
        let mut eval = Evaluator::default();
        let score = |eval: &mut Evaluator, fen: &str| {
            let b = Board::from_fen(fen).expect("input FEN");
            eval.search_score(&b) - eval.evaluate(&b)
        };
        let open = "7k/8/8/PP6/8/8/8/4K3 w - -";
        assert_eq!(score(&mut eval, open), 70);
        assert!(score(&mut eval, "7k/8/nn6/PP6/8/8/8/4K3 w - -") < 25);
        assert_eq!(score(&mut eval, open), 70);
    }
}
