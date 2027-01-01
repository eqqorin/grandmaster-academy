//! A root fallback for the case where no iteration completes. No time or node credit.
use super::{promotion_gain, victim, Board, Move, VALUE};
use crate::escapes::Escapes;

pub(super) fn select(b: &mut Board) -> Option<Move> {
    let parent = *b;
    let danger = Escapes::collect(&parent);
    let mut best = None;
    let mut best_score = i32::MIN;
    let mut best_static = i32::MIN;
    parent.pseudo_moves(|mv| {
        let undo = b.make_move(mv);
        if !b.checked(parent.side) {
            let capture = victim(&parent, mv);
            let gain = promotion_gain(mv) + capture.map_or(0, |v| VALUE[v]) - b.see(mv.to);
            // Keep non-losing exchanges. Use checks, escapes and captures to break ties.
            let score = gain * 16
                + 4 * i32::from(b.checked(b.side))
                + 2 * i32::from(danger.rescues(&parent, mv))
                + i32::from(capture.is_some());
            if score >= best_score {
                // The child is from the opponent's point of view. No table lookup,
                // allocation, recursive search or node credit for the tie break.
                let positional = -crate::eval::evaluate(b);
                if score > best_score || positional > best_static {
                    best = Some(mv);
                    best_score = score;
                    best_static = positional;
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
            assert_eq!(select(&mut b).map(Move::uci).as_deref(), wanted);
            assert_eq!(b.key, key);
        }
        Ok(())
    }
}
