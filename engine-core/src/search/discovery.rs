//! A quiet discovered check can leave two separate threats after the reply.
//! Identify the stationary checker on the board *after* the legal move.
use super::{Board, Move, B, K, N, Q, R};
use crate::attacks::{attacks, KING_LINES};

#[inline(always)]
pub(super) fn after_quiet(child: &Board, mv: Move) -> bool {
    // Reserve the extra ply for minor pieces. Extending king moves
    // and pawn breaks can displace a full iteration in sparse endings.
    if !matches!(mv.kind, B | N) {
        return false;
    }
    let king = child.pieces[child.side][K].trailing_zeros() as usize;
    if KING_LINES[king] & (1 << mv.from) == 0 {
        return false;
    }
    let us = &child.pieces[1 - child.side];
    let stationary = !(1u64 << mv.to);
    let occ = child.occupied();
    (attacks(R, king, occ) & (us[R] | us[Q]) | attacks(B, king, occ) & (us[B] | us[Q])) & stationary
        != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extend_only_minor_piece_discoveries_including_double_check() -> Result<(), &'static str> {
        for (fen, token, check, discovered) in [
            ("7k/8/8/8/3N4/8/8/B5K1 w - - 0 1", "d4f5", true, true),
            ("b5k1/8/8/3n4/8/8/8/7K b - - 0 1", "d5f4", true, true),
            ("4k3/8/8/8/8/8/4B3/K3Q3 w - - 0 1", "e2b5", true, true),
            ("4k3/8/8/8/8/8/4K3/4R3 w - - 0 1", "e2d3", true, false),
            ("4k3/8/8/8/8/8/4K3/4R3 w - - 0 1", "e2e3", false, false),
            ("7k/8/8/8/8/4B3/8/K7 w - - 0 1", "e3d4", true, false),
            ("7k/8/8/8/8/8/4R3/K7 w - - 0 1", "e2e8", true, false),
            ("5k2/8/8/8/8/8/8/4K2R w K - 0 1", "e1g1", true, false),
        ] {
            let mut board = Board::from_fen(fen)?;
            let mut chosen = None;
            board.legal_moves(|mv| {
                if mv.matches_uci(token) {
                    chosen = Some(mv);
                }
            });
            let mv = chosen.ok_or("missing legal test move")?;
            let _ = board.make_move(mv);
            assert_eq!(board.in_check(), check, "{token}");
            assert_eq!(after_quiet(&board, mv), discovered, "{token}");
        }
        Ok(())
    }
}
