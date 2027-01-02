//! Search one ply less on deep side branches with no saved move.
use super::{Board, P};

#[inline]
pub(super) fn budget(b: &Board, depth: u8, hint: u16, ordinary: bool) -> u8 {
    if !ordinary || depth < 4 || hint != 0 {
        return depth;
    }
    let advanced =
        (b.pieces[0][P] & 0x00ff_ffff_0000_0000) | (b.pieces[1][P] & 0x0000_0000_ffff_ff00);
    if advanced == 0 && b.ep.is_none() && (b.occ[0] | b.occ[1]).count_ones() >= 12 {
        depth - 1
    } else {
        depth
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_deep_scouts_without_a_hint() {
        let board =
            Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -").expect("start");
        for d in 1..=64 {
            assert_eq!(budget(&board, d, 0, true), d - u8::from(d >= 4));
            assert_eq!(budget(&board, d, 1, true), d);
            assert_eq!(budget(&board, d, 0, false), d);
        }
    }

    #[test]
    fn protect_advanced_pawns_and_endgames() {
        for fen in [
            "rnbqkbnr/pppppppp/8/P7/8/8/1PPPPPPP/RNBQKBNR b KQkq -",
            "rnbqkbnr/ppppppp1/8/8/7p/8/PPPPPPPP/RNBQKBNR w KQkq -",
            "r3k2r/pppp4/8/8/8/8/PP6/R3K3 w - -",
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3",
        ] {
            let board = Board::from_fen(fen).expect("diagram");
            assert_eq!(budget(&board, 6, 0, true), 6, "{fen}");
        }
        let twelve = Board::from_fen("r3k2r/pppp4/8/8/8/8/PPP5/R3K3 w - -").expect("twelve");
        assert_eq!(budget(&twelve, 6, 0, true), 5);
    }
}
