//! Keep the side to move in the search when a small pawn ending can turn on tempo.
use super::{Board, K, P};

#[inline]
pub(super) fn sparse_race(board: &Board) -> bool {
    // White ranks 5 to 7 and Black ranks 2 to 4. No scan of the move list.
    let advanced = (board.pieces[0][P] & 0x00ff_ffff_0000_0000)
        | (board.pieces[1][P] & 0x0000_0000_ffff_ff00);
    advanced != 0 && (board.occ[0] | board.occ[1]).count_ones() <= 8
}

#[inline]
pub(super) fn protect(reduction: u8, race: bool, piece: usize) -> u8 {
    if race && matches!(piece, P | K) {
        reduction.saturating_sub(1)
    } else {
        reduction
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::{B, N, Q, R};

    #[test]
    fn rank_boundary_both_colors_and_files() {
        for (fen, active) in [
            ("4k3/8/8/P7/8/8/8/4K3 b - -", true),
            ("4k3/8/8/8/P7/8/8/4K3 b - -", false),
            ("4k3/8/8/8/7p/8/8/4K3 w - -", true),
            ("4k3/8/8/7p/8/8/8/4K3 w - -", false),
            ("4k3/7P/8/8/8/8/8/4K3 w - -", true),
            ("4k3/8/8/8/8/8/p7/4K3 b - -", true),
            ("4k3/8/8/8/8/8/5N2/4K3 w - -", false),
        ] {
            let b = Board::from_fen(fen).expect("test diagram");
            assert_eq!(sparse_race(&b), active, "{fen}");
        }
    }

    #[test]
    fn eight_piece_threshold_is_inclusive() {
        let eight = Board::from_fen("4k3/pp6/8/4P3/8/8/PP6/R3K3 w - -").expect("eight");
        let nine = Board::from_fen("4k3/pp6/8/4P3/8/8/PPP5/R3K3 w - -").expect("nine");
        assert!(sparse_race(&eight));
        assert!(!sparse_race(&nine));
    }

    #[test]
    fn protect_only_slow_king_and_pawn_moves() {
        for kind in [P, K, Q, R, B, N] {
            for n in 0u8..=12 {
                assert_eq!(protect(n, false, kind), n);
                assert_eq!(protect(n, true, kind), if kind == K || kind == P {
                    n.saturating_sub(1)
                } else {
                    n
                });
            }
        }
    }
}
