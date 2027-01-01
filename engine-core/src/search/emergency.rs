//! Last resort when no iteration finishes. Check terminal moves with
//! the legal generator, without entering the recursive search or its table.
use super::{drawn, first_legal, promotion_gain, victim, Board, Move, VALUE};
use crate::escapes::Escapes;

fn mate_in_one(b: &Board) -> Option<Move> {
    let checks = crate::movegen::QuietChecks::new(b);
    let mut mate = None;
    b.pseudo_moves(|mv| {
        // Promotions change piece type and en passant opens a second
        // square. The quiet-check prefilter cannot exclude these moves.
        if mate.is_some() || (mv.promote == 0 && Some(mv.to) != b.ep && !checks.possible(mv)) {
            return;
        }
        let mut child = *b;
        let _ = child.make_move(mv);
        if !child.checked(b.side) && child.in_check() && first_legal(&mut child).is_none() {
            mate = Some(mv);
        }
    });
    mate
}

pub(super) fn select(b: &mut Board, path: &[u64]) -> Option<(Move, bool)> {
    if let Some(win) = mate_in_one(b) {
        return Some((win, true));
    }
    let parent = *b;
    let danger = Escapes::collect(&parent);
    let mut best = None;
    let mut best_rank = (false, i32::MIN, i32::MIN);
    parent.pseudo_moves(|mv| {
        let undo = b.make_move(mv);
        if !b.checked(parent.side) {
            let capture = victim(&parent, mv);
            let gain = promotion_gain(mv) + capture.map_or(0, |v| VALUE[v]) - b.see(mv.to);
            let score = gain * 16
                + 4 * i32::from(b.in_check())
                + 2 * i32::from(danger.rescues(&parent, mv))
                + i32::from(capture.is_some());
            // Once a safe move has been found, ignore alternatives that
            // could not beat it even with the same safety classification.
            if !best_rank.0 || score >= best_rank.1 {
                let safe = drawn(b, path) || mate_in_one(b).is_none();
                let rank = (safe, score, -crate::eval::evaluate(b));
                if rank > best_rank {
                    best = Some((mv, false));
                    best_rank = rank;
                }
            }
        }
        b.unmake_move(undo);
    });
    best
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn take_mate_over_material_and_avoid_giving_it_away() -> Result<(), &'static str> {
        for (fen, winning) in [
            ("6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 99 60", true),
            ("6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 b - - 0 1", false),
        ] {
            let mut b = Board::from_fen(fen)?;
            let original = b;
            let (mv, mate) = select(&mut b, &[]).ok_or("missing fallback")?;
            assert_eq!(b, original);
            assert_eq!(mate, winning);
            if winning {
                assert_eq!(mv.uci(), "a1a8");
            }
            let _ = b.make_move(mv);
            assert!(mate_in_one(&b).is_none());
        }
        Ok(())
    }

    #[test]
    fn respects_check_and_special_moves() -> Result<(), &'static str> {
        for (fen, wanted) in [
            ("7k/P7/8/8/8/8/8/K7 w - - 0 1", Some("a7a8q")),
            ("7k/8/8/3pP3/8/8/8/K7 w - d6 0 2", Some("e5d6")),
            ("7k/8/8/8/8/8/4q3/4K3 w - - 0 1", Some("e1e2")),
            ("7k/6Q1/6K1/8/8/8/8/8 b - - 0 2", None),
            ("7k/5Q2/6K1/8/8/8/8/8 b - - 0 2", None),
        ] {
            let mut b = Board::from_fen(fen)?;
            let key = b.key;
            assert_eq!(
                select(&mut b, &[]).map(|(mv, _)| mv.uci()).as_deref(),
                wanted
            );
            assert_eq!(b.key, key);
        }
        Ok(())
    }
}
