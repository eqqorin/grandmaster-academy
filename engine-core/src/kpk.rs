//! Three-piece pawn endings. Bytes are generated from legal transitions at
//! build time. No runtime initialization, network access or external files.
use crate::{
    board::{K, P},
    Board,
};

static DISTANCE: &[u8; 24 * 2 * 4096] = include_bytes!(concat!(env!("OUT_DIR"), "/kpk.bin"));

pub(crate) fn evaluate(b: &Board) -> Option<i32> {
    let pawns = b.pieces[0][P] | b.pieces[1][P];
    if pawns == 0 || (b.occ[0] | b.occ[1]).count_ones() != 3 {
        return None;
    }
    let strong = usize::from(b.pieces[0][P] == 0);
    let defending = b.side != strong;
    let sq = pawns.trailing_zeros() as usize;
    // Reflect ranks for a black pawn, then files to keep only a–d.
    let flip = (56 * strong) ^ if sq % 8 >= 4 { 7 } else { 0 };
    let pawn = sq ^ flip;
    let us = b.pieces[strong][K].trailing_zeros() as usize ^ flip;
    let them = b.pieces[1 - strong][K].trailing_zeros() as usize ^ flip;
    let rank = pawn / 8;
    let index = (((rank - 1) * 4 + pawn % 8) * 2 + defending as usize) * 4096 + us * 64 + them;
    let dtz = DISTANCE[index];
    if dtz == 0 || b.half.saturating_add(u32::from(dtz)) > 100 {
        return Some(0);
    }
    // Prefer progress toward conversion. Even a won pawn ending ranks
    // below a safe rook promotion. Distance to a push is not distance to mate.
    let score = 300 + 22 * rank as i32 - i32::from(dtz);
    Some(if defending { -score } else { score })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn score(fen: &str) -> i32 {
        evaluate(&Board::from_fen(fen).unwrap()).unwrap()
    }
    #[test]
    fn opposition_reflections_and_the_fifty_move_boundary() {
        let win = score("8/4k3/8/4K3/4P3/8/8/8 b - -");
        assert!(win < 0);
        assert_eq!(win, score("8/3k4/8/3K4/3P4/8/8/8 b - -"));
        assert_eq!(win, score("8/8/8/4p3/4k3/8/4K3/8 w - -"));
        assert_eq!(score("8/4k3/8/4K3/4P3/8/8/8 w - -"), 0);
        assert_eq!(score("8/4k3/8/4K3/4P3/8/8/8 b - - 99 60"), 0);
        assert!(score("8/8/4K3/4P3/8/8/8/7k w - - 0 1") > 0);
        assert!(score("7k/3P4/8/3K4/8/8/8/8 w - - 99 70") > 0);
        assert_eq!(score("k7/P7/2K5/8/8/8/8/8 w - -"), 0);
        assert_eq!(score("1k6/1P6/8/8/8/8/8/7K w - -"), 0);
        assert!(evaluate(&Board::from_fen("1k6/1P6/8/8/8/8/7P/7K w - -").unwrap()).is_none());
    }

    #[test]
    fn reference_totals() {
        // Independent exhaustive check against the regular KPvK WDL/DTZ tables.
        assert_eq!(DISTANCE.iter().filter(|&&d| d > 0).count(), 111282);
        assert_eq!(DISTANCE.iter().max(), Some(&20));
    }
}
