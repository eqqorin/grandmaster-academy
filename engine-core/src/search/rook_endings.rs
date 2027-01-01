//! Try forcing rook moves early. When exchanges leave just kings and pawns,
//! allow time to see the recapture and the next pawn-race tempo.
use super::{Board, Move, B, K, MAX_EXTENSIONS, N, P, Q, R};
use crate::movegen::attacks;

#[inline(always)]
pub(super) fn applies(b: &Board) -> bool {
    let [a, d] = &b.pieces;
    a[N] | a[B] | a[Q] | d[N] | d[B] | d[Q] == 0
}

/// An ordering hint only. The rook may itself be attacked or pinned.
/// Captures, hash moves and killers are handled by the caller.
#[inline(always)]
pub(super) fn forcing(b: &Board, mv: Move) -> bool {
    let enemy = &b.pieces[1 - b.side];
    mv.kind == R && attacks(R, mv.to, b.occupied() ^ (1 << mv.from)) & (enemy[R] | enemy[K]) != 0
}

/// Called after a capture or promotion in a rook or pawn ending. A promotion
/// leaves a piece, so it cannot qualify. Use the existing check extension
/// budget to bound total extra depth on a line.
#[inline(always)]
pub(super) fn extra_plies(child: &Board, used: u8) -> u8 {
    let [a, d] = &child.pieces;
    let pawns = a[P] | d[P];
    if pawns != 0 && child.occupied() == (pawns | a[K] | d[K]) {
        MAX_EXTENSIONS.saturating_sub(used).min(2)
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn generated(b: &mut Board, code: &str) -> Result<Move, &'static str> {
        let mut result = None;
        b.legal_moves(|mv| {
            if mv.matches_uci(code) {
                result = Some(mv);
            }
        });
        result.ok_or("expected a legal move")
    }

    #[test]
    fn checks_attacks_and_blockers() -> Result<(), &'static str> {
        for (fen, code, expected) in [
            ("4k3/8/8/3r4/8/8/8/R5K1 w - -", "a1a5", true),
            ("4k3/8/8/1P1r4/8/8/8/R5K1 w - -", "a1a5", false),
            ("4k3/8/8/8/8/8/8/R5K1 w - -", "a1e1", true),
            ("r5k1/8/8/8/8/8/8/4K3 b - -", "a8e8", true),
            ("4k3/8/8/8/8/8/8/R5K1 w - -", "g1f1", false),
        ] {
            let mut b = Board::from_fen(fen)?;
            assert!(applies(&b));
            let mv = generated(&mut b, code)?;
            assert_eq!(forcing(&b, mv), expected, "{code}");
        }
        for fen in [
            "4k3/8/8/8/3N4/8/8/R5K1 w - -",
            "4k3/8/8/8/3b4/8/8/R5K1 w - -",
            "4k3/8/8/8/3Q4/8/8/R5K1 w - -",
        ] {
            assert!(!applies(&Board::from_fen(fen)?));
        }
        Ok(())
    }

    #[test]
    fn only_pawn_endings_use_remaining_extension_budget() -> Result<(), &'static str> {
        let mut b = Board::from_fen("4k3/p7/8/8/8/2r5/1P6/4K3 w - -")?;
        assert_eq!(extra_plies(&b, 0), 0);
        let mv = generated(&mut b, "b2c3")?;
        let _ = b.make_move(mv);
        assert_eq!(extra_plies(&b, 0), 2);
        assert_eq!(extra_plies(&b, MAX_EXTENSIONS - 1), 1);
        assert_eq!(extra_plies(&b, MAX_EXTENSIONS), 0);
        for fen in ["4k3/8/8/8/8/8/8/4K3 b - -", "Q3k3/1p6/8/8/8/8/8/4K3 b - -"] {
            assert_eq!(extra_plies(&Board::from_fen(fen)?, 0), 0);
        }
        Ok(())
    }
}
