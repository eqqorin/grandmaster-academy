//! Search-only penalty for an enemy pawn making contact with the king's shelter.
//! A pawn's support, contact and rook backing are geometric, not a forced win.
use super::*;

#[inline]
fn danger(b: &Board, defender: usize, cover: u64) -> i32 {
    let side = 1 - defender;
    let us = &b.pieces[defender];
    let them = &b.pieces[side];
    if them[Q] == 0 || them[R] == 0 {
        return 0;
    }
    let king = us[K].trailing_zeros() as usize;
    if relative(king, defender) / 8 > 1 || (3..=4).contains(&(king % 8)) {
        return 0;
    }
    let center = king.clamp((king & 56) + 1, (king & 56) + 6);
    let first = forward((1 << center) | adjacent(1 << center), defender);
    let second = forward(first, defender);
    let third = forward(second, defender);
    let mut chain = (second | third) & them[P];
    let shelter = (first | second) & us[P];
    if chain == 0 || shelter == 0 {
        return 0;
    }
    let mut cost = 0;
    while chain != 0 {
        let sq = pop(&mut chain);
        let bit = 1u64 << sq;
        if adjacent(forward(bit, side)) & shelter == 0 {
            continue;
        }
        let protected = cover & bit != 0;
        let rooks = them[R] & (FILE_A << (sq % 8));
        let behind = rooks & ahead(sq, defender);
        let backed = behind != 0 && attacks(R, sq, b.occ[0] | b.occ[1]) & behind != 0;
        if protected || backed {
            cost += 14 + 18 * i32::from(protected) + 20 * i32::from(backed)
                + 12 * i32::from(bit & second != 0);
        }
    }
    cost.min(80)
}

#[inline]
pub(super) fn score(b: &Board, p: Pawns, phase: i32) -> i32 {
    let white = danger(b, 1, p.attacks[0]) - danger(b, 0, p.attacks[1]);
    sign(b.side) * white * phase / MAX_PHASE
}

#[cfg(test)]
mod tests {
    use super::*;

    fn raw(fen: &str) -> Result<i32, &'static str> {
        let b = Board::from_fen(fen)?;
        let p = pawn_features(&b, &mut |_, _| {});
        Ok(score(&b, p, MAX_PHASE))
    }

    #[test]
    fn contact_both_colors() -> Result<(), &'static str> {
        assert_eq!(raw("6k1/7p/6p1/5P2/4P3/8/8/3Q1RK1 w - -")?, 52);
        assert_eq!(raw("6k1/7p/6p1/5P2/4P3/8/8/3Q1RK1 b - -")?, -52);
        assert_eq!(raw("3q1rk1/8/8/4p3/5p2/6P1/7P/6K1 b - -")?, 52);
        Ok(())
    }

    #[test]
    fn contact_requires_resources() -> Result<(), &'static str> {
        assert_eq!(raw("6k1/7p/6p1/5P2/4PN2/8/8/3Q1RK1 w - -")?, 32);
        assert_eq!(raw("6k1/7p/6p1/5P2/8/8/8/3Q1RK1 w - -")?, 34);
        for fen in [
            "6k1/7p/6p1/5P2/8/8/8/R2Q2K1 w - -",
            "6k1/7p/8/5P2/4P3/8/8/3Q1RK1 w - -",
            "6k1/7p/6p1/5P2/4P3/8/8/5RK1 w - -",
            "6k1/7p/6p1/8/4PP2/8/8/3Q1RK1 w - -",
        ] {
            assert_eq!(raw(fen)?, 0);
        }
        Ok(())
    }
}
