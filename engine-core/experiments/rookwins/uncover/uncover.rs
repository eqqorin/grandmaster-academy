//! Quiet pawn pushes can expose attacks by the slider behind them.
use super::*;
use crate::movegen::{attacks, pop};

/// Caller already requires a quiet, non-promoting pawn push.
/// Check for a new line to an enemy knight, bishop, rook or queen.
/// This indicator changes search allocation only, never legality or score.
#[inline]
pub(super) fn reveals(b: &Board, mv: Move) -> bool {
    let us = &b.pieces[b.side];
    let them = &b.pieces[1 - b.side];
    let victims = them[N] | them[B] | them[R] | them[Q];
    let occ = b.occ[0] | b.occ[1];
    let after = (occ ^ (1u64 << mv.from)) | (1u64 << mv.to);
    let rank = 0xffu64 << (mv.from & 56);
    // A straight push cannot open the file through both sides of its origin.
    if victims & rank != 0 && (us[Q] | us[R]) & rank != 0 {
        let near = attacks(R, mv.from, occ) & rank;
        if near & victims != 0 && near & (us[Q] | us[R]) != 0 {
            return true;
        }
    }
    let near = attacks(B, mv.from, occ);
    let targets = near & victims;
    if targets == 0 {
        return false;
    }
    let mut sliders = near & (us[B] | us[Q]);
    while sliders != 0 {
        // Neighbors on two perpendicular diagonals must not count.
        if attacks(B, pop(&mut sliders), after) & targets != 0 {
            return true;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_discovered_attacks_on_non_pawns() -> Result<(), &'static str> {
        for (fen, push, expected) in [
            ("1k6/4qpB1/8/8/8/8/8/K7 b - -", "f7f6", true),
            ("1k6/8/8/8/8/8/4RPn1/K7 w - -", "f2f4", true),
            ("1k6/8/8/8/8/8/4RPp1/K7 w - -", "f2f3", false),
            ("1k6/8/8/5r2/4P3/3B4/8/K7 w - -", "e4e5", true),
            ("1k6/8/8/3r4/4P3/3B4/8/K7 w - -", "e4e5", false),
            ("1k6/8/8/8/4n3/8/4P3/K3R3 w - -", "e2e3", false),
        ] {
            let mut b = Board::from_fen(fen)?;
            let mut found = None;
            b.legal_moves(|m| {
                if m.uci() == push {
                    found = Some(m);
                }
            });
            assert_eq!(reveals(&b, found.ok_or("missing push")?), expected, "{fen}");
        }
        Ok(())
    }
}
