//! A static estimate for KR versus KP, never a search bound or a solved score.
use super::{Board, K, P, R};

#[path = "geometry.rs"]
mod geometry;

mod parameters {
    include!("tree.rs");
}

#[inline]
fn score(b: &Board) -> Option<i32> {
    if (b.occ[0] | b.occ[1]).count_ones() != 4 {
        return None;
    }
    let pawn_side = usize::from(b.pieces[0][P] == 0);
    let rook_side = 1 - pawn_side;
    if b.pieces[pawn_side][P] == 0 || b.pieces[rook_side][R] == 0 {
        return None;
    }
    let pawn = b.pieces[pawn_side][P].trailing_zeros() as i16;
    let flip = (56 * pawn_side as i16) ^ if pawn & 4 != 0 { 7 } else { 0 };
    let square = |color: usize, piece: usize| b.pieces[color][piece].trailing_zeros() as i16 ^ flip;
    let features = geometry::extract(
        pawn ^ flip,
        square(pawn_side, K),
        square(rook_side, K),
        square(rook_side, R),
        i16::from(b.side == rook_side),
    );
    let mut node = 0;
    loop {
        let [feature, split, left, right] = parameters::NODES[node];
        if feature < 0 {
            let cp = i32::from(split);
            return Some(if b.side == rook_side { cp } else { -cp });
        }
        node = if features[feature as usize] <= split { left } else { right } as usize;
    }
}

#[inline]
pub fn adjust(b: &Board, cp: i32) -> i32 {
    score(b).map_or(cp, |estimate| (cp + 3 * estimate) / 4)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orientation_and_turn() -> Result<(), &'static str> {
        for side in ["w", "b"] {
            let other = if side == "w" { "b" } else { "w" };
            let b = Board::from_fen(&format!("8/8/KP6/8/8/8/4r1k1/8 {side} - -"))?;
            let mirror = Board::from_fen(&format!("8/8/6PK/8/8/8/1k1r4/8 {side} - -"))?;
            let swap = Board::from_fen(&format!("8/4R1K1/8/8/8/kp6/8/8 {other} - -"))?;
            assert!(score(&b).is_some());
            assert_eq!(score(&b), score(&mirror));
            assert_eq!(score(&b), score(&swap));
        }
        Ok(())
    }

    #[test]
    fn leave_unrelated_endings_alone() -> Result<(), &'static str> {
        for fen in [
            "8/8/KP6/8/8/8/6k1/8 b - -",
            "8/8/KP6/8/8/8/4b1k1/8 b - -",
            "8/8/KP6/8/8/8/4R1k1/8 b - -",
            "8/8/KP6/8/8/3P4/4r1k1/8 b - -",
            "8/8/K7/8/8/8/4r1k1/3N4 b - -",
        ] {
            let b = Board::from_fen(fen)?;
            assert_eq!(score(&b), None);
            assert_eq!(adjust(&b, -321), -321);
        }
        Ok(())
    }

    #[test]
    fn finite_and_bounded() {
        let nodes = &parameters::NODES;
        let mut depth = [0; 1023];
        for (i, &[feature, split, a, b]) in nodes.iter().enumerate() {
            assert!(depth[i] <= 16);
            if feature < 0 {
                assert!(split.abs() <= 440);
            } else {
                assert!(feature < 32);
                for child in [a as usize, b as usize] {
                    assert!(child > i && child < nodes.len());
                    depth[child] = depth[i] + 1;
                }
            }
        }
    }
}
