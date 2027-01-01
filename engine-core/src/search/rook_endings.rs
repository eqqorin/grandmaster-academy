//! Try forcing rook moves early. When exchanges leave just kings and pawns,
//! allow time to see the recapture and the next pawn-race tempo.
use super::{Board, Move, B, K, MAX_EXTENSIONS, N, P, Q, R};
use crate::movegen::attacks;

#[inline(always)]
pub(super) fn applies(b: &Board) -> bool {
    let [a, d] = &b.pieces;
    a[N] | a[B] | a[Q] | d[N] | d[B] | d[Q] == 0
}

/// A pawn two pushes from promotion, from its own side of the board.
#[inline(always)]
pub(super) const fn on_sixth(b: &Board) -> bool {
    (b.pieces[0][P] & (0xff << 40)) | (b.pieces[1][P] & (0xff << 16)) != 0
}

/// An ordering hint only. The rook may itself be attacked or pinned.
/// Captures, hash moves and killers are handled by the caller.
#[inline(always)]
pub(super) fn forcing(b: &Board, mv: Move) -> bool {
    let enemy = &b.pieces[1 - b.side];
    mv.kind == R && attacks(R, mv.to, b.occupied() ^ (1 << mv.from)) & (enemy[R] | enemy[K]) != 0
}

/// A runner on the sixth rank can queen in two moves. Look from the
/// perspective of the side that took the last rook, normalized to White.
/// A clear file and a distant king justify more search, never a win score.
#[inline(always)]
fn urgent_race(child: &Board) -> bool {
    let flip = child.side == 0;
    let orient = |mask: u64| if flip { mask.swap_bytes() } else { mask };
    let defender = &child.pieces[child.side];
    let attackers = orient(child.pieces[1 - child.side][P]);
    let guards = orient(defender[P]);
    // Promotions available now are already searched in quiescence.
    if guards & 0xff00 != 0 || attackers & (0xff << 48) != 0 {
        return false;
    }
    let mut runners = attackers & (0xff << 40);
    let occupied = orient(child.occupied());
    let king = orient(defender[K]).trailing_zeros() as usize;
    while runners != 0 {
        let square = crate::movegen::pop(&mut runners);
        let path = (1u64 << (square + 8)) | (1u64 << (square + 16));
        let adjacent =
            ((path & !0x8080_8080_8080_8080) << 1) | ((path & !0x0101_0101_0101_0101) >> 1);
        // The defender moves first. Three king moves include the last
        // chance to capture the promoting piece on its destination square.
        let distance = (king % 8).abs_diff(square % 8).max(7 - king / 8);
        if path & occupied == 0 && adjacent & guards == 0 && distance > 3 {
            return true;
        }
    }
    false
}

/// Called after a capture or promotion in a rook or pawn ending. A promotion
/// leaves a piece, so it cannot qualify. Use the existing check extension
/// budget to bound total extra depth on a line.
#[inline(always)]
pub(super) fn extra_plies(child: &Board, race: bool, used: u8) -> u8 {
    let [a, d] = &child.pieces;
    let pawns = a[P] | d[P];
    if pawns != 0 && child.occupied() == (pawns | a[K] | d[K]) {
        let available = MAX_EXTENSIONS.saturating_sub(used);
        let desired = if available > 2 && race && urgent_race(child) {
            4
        } else {
            2
        };
        available.min(desired)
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
    fn sixth_rank_is_relative_to_pawn_color() -> Result<(), &'static str> {
        for (fen, expected) in [
            ("k7/8/P7/8/8/8/8/5RK1 w - -", true),
            ("k7/8/8/8/8/7p/8/5RK1 w - -", true),
            ("k7/8/p7/8/8/7P/8/5RK1 w - -", false),
            ("k7/8/8/P7/7p/8/8/5RK1 w - -", false),
        ] {
            assert_eq!(on_sixth(&Board::from_fen(fen)?), expected, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn extra_tempo_only_on_the_last_rook_capture() -> Result<(), &'static str> {
        for fen in [
            "8/8/2p5/3k2Pp/7P/P1p1P1K1/5P2/8 w - - 0 35",
            "8/5p2/p1P1p1k1/7p/3K2pP/2P5/8/8 b - - 0 35",
        ] {
            let board = Board::from_fen(fen)?;
            assert!(urgent_race(&board));
            assert_eq!(extra_plies(&board, false, 0), 2);
            for used in 0..=MAX_EXTENSIONS {
                assert_eq!(
                    extra_plies(&board, true, used),
                    (MAX_EXTENSIONS - used).min(4)
                );
            }
        }
        Ok(())
    }

    #[test]
    fn runner_requires_a_clear_lane_and_a_distant_king() -> Result<(), &'static str> {
        for (fen, expect) in [
            ("k7/8/8/8/8/2p3K1/8/8 w - -", true),
            ("k7/8/8/8/8/2p2K2/8/8 w - -", false),
            ("k7/8/8/8/8/2p3K1/2P5/8 w - -", false),
            ("k7/8/8/8/8/2p3K1/1P6/8 w - -", false),
            ("k7/8/8/8/8/2p3K1/7p/8 w - -", false),
            ("k7/7P/8/8/8/2p3K1/8/8 w - -", false),
            ("k7/8/8/8/2p5/6K1/8/8 w - -", false),
            ("k7/8/8/8/8/p5K1/7P/8 w - -", true),
            ("k7/8/8/8/8/1K5p/P7/8 w - -", true),
        ] {
            assert_eq!(urgent_race(&Board::from_fen(fen)?), expect, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn only_pawn_endings_use_remaining_extension_budget() -> Result<(), &'static str> {
        let mut b = Board::from_fen("4k3/p7/8/8/8/2r5/1P6/4K3 w - -")?;
        assert_eq!(extra_plies(&b, true, 0), 0);
        let mv = generated(&mut b, "b2c3")?;
        let _ = b.make_move(mv);
        assert_eq!(extra_plies(&b, true, 0), 2);
        assert_eq!(extra_plies(&b, true, MAX_EXTENSIONS - 1), 1);
        assert_eq!(extra_plies(&b, true, MAX_EXTENSIONS), 0);
        for fen in ["4k3/8/8/8/8/8/8/4K3 b - -", "Q3k3/1p6/8/8/8/8/8/4K3 b - -"] {
            assert_eq!(extra_plies(&Board::from_fen(fen)?, true, 0), 0);
        }
        Ok(())
    }
}
