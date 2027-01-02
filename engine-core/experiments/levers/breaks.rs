//! Search quiet advances that attack the supporting pawn of an enemy chain.
use super::*;
use crate::movegen::PAWNS;

#[inline]
pub(super) fn undermines(b: &Board, mv: Move) -> bool {
    if mv.kind != P || mv.promote != 0 || mv.from % 8 != mv.to % 8 {
        return false;
    }
    let them = 1 - b.side;
    let pawns = b.pieces[them][P];
    let mut targets = PAWNS[b.side][mv.to] & pawns;
    while targets != 0 {
        let sq = targets.trailing_zeros() as usize;
        if PAWNS[them][sq] & pawns != 0 {
            return true;
        }
        targets &= targets - 1;
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn probe(fen: &str, uci: &str) -> Result<Option<bool>, &'static str> {
        let mut b = Board::from_fen(fen)?;
        let before = b;
        let mut value = None;
        b.legal_moves(|mv| {
            if mv.uci() == uci {
                value = Some(undermines(&before, mv));
            }
        });
        Ok(value)
    }

    #[test]
    fn mirror_breaks() -> Result<(), &'static str> {
        for (fen, two, one) in [
            ("6k1/1p6/8/3P4/2P5/8/8/6K1 b - -", "b7b5", "b7b6"),
            ("6k1/8/8/2p5/3p4/8/1P6/6K1 w - -", "b2b4", "b2b3"),
        ] {
            assert_eq!(probe(fen, two)?, Some(true));
            assert_eq!(probe(fen, one)?, Some(false));
        }
        Ok(())
    }

    #[test]
    fn isolated_pawn_is_not_a_chain() -> Result<(), &'static str> {
        assert_eq!(probe("6k1/1p6/8/8/2P5/8/8/6K1 b - -", "b7b5")?, Some(false));
        assert_eq!(probe("6k1/8/8/1p6/2p5/P7/8/6K1 w - -", "a3a4")?, Some(true));
        assert_eq!(probe("6k1/8/8/7p/6p1/P7/8/6K1 w - -", "a3a4")?, Some(false));
        Ok(())
    }
}
