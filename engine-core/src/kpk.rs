//! One or two pawns against a bare king. Bytes are generated from legal transitions at
//! build time. No runtime initialization, network access or external files.
use crate::{
    board::{K, P},
    Board,
};

static DISTANCE: &[u8; 24 * 2 * 4096] = include_bytes!(concat!(env!("OUT_DIR"), "/kpk.bin"));

static TWO: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/kppk.bin"));

fn two_pawns(b: &Board, pawns: u64, strong: usize) -> i32 {
    let flip = 56 * strong;
    let a = pawns.trailing_zeros() as usize ^ flip;
    let c = (63 - pawns.leading_zeros() as usize) ^ flip;
    let high = a.max(c) - 8;
    let pair = high * (high - 1) / 2 + a.min(c) - 8;
    let us = b.pieces[strong][K].trailing_zeros() as usize ^ flip;
    let them = b.pieces[1 - strong][K].trailing_zeros() as usize ^ flip;
    let defending = b.side != strong;
    let pos = (pair * 128 + 64 * usize::from(defending) + us) * 2;
    let row = usize::from(u16::from_le_bytes([TWO[pos], TWO[pos + 1]]));
    let entry = TWO[1128 * 128 * 2 + 32 * row + them / 2];
    let distance = (entry >> (4 * (them % 2))) & 15;
    if distance == 0 || b.half.saturating_add(u32::from(distance)) > 100 {
        return 0;
    }
    let score = 410 + 5 * (a / 8 + c / 8) as i32 - i32::from(distance);
    if defending {
        -score
    } else {
        score
    }
}

pub(crate) fn evaluate(b: &Board) -> Option<i32> {
    let pawns = b.pieces[0][P] | b.pieces[1][P];
    let count = (b.occ[0] | b.occ[1]).count_ones();
    if count == 4 && pawns.count_ones() == 2 && (b.pieces[0][P] == 0 || b.pieces[1][P] == 0) {
        return Some(two_pawns(b, pawns, usize::from(b.pieces[0][P] == 0)));
    }
    if pawns == 0 || count != 3 {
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
        // The distant second pawn wins even though the b-pawn is blocked.
        assert!(score("1k6/1P6/8/8/8/8/7P/7K w - -") > 0);
    }

    #[test]
    fn two_pawn_promotion_and_captures() -> Result<(), &'static str> {
        // A defending king can blockade both pawns or catch a promotion.
        assert_eq!(score("1k6/1P6/2K5/1P6/8/8/8/8 w - -"), 0);
        assert_eq!(score("8/8/8/8/8/P4k2/P7/K7 w - -"), 0);
        let win = score("8/8/8/8/8/8/PP6/K1k5 w - - 99 70");
        assert!(win > 0);
        assert_eq!(win, score("k1K5/pp6/8/8/8/8/8/8 b - - 99 70"));
        // At the longest delay, one halfmove changes the outcome.
        assert!(score("8/1P6/Pk6/8/8/8/8/K7 b - - 85 70") < 0);
        assert_eq!(score("8/1P6/Pk6/8/8/8/8/K7 b - - 86 70"), 0);
        for fen in [
            "1k6/1P6/8/8/8/7p/8/7K w - -",
            "1k6/1P6/8/8/8/8/7R/7K w - -",
            "1k6/1P6/8/8/8/8/6PP/7K w - -",
        ] {
            assert!(evaluate(&Board::from_fen(fen)?).is_none());
        }
        Ok(())
    }

    #[test]
    fn reference_totals() {
        // Independent exhaustive check against the regular KPvK WDL/DTZ tables.
        assert_eq!(DISTANCE.iter().filter(|&&d| d > 0).count(), 111282);
        assert_eq!(DISTANCE.iter().max(), Some(&20));
    }
}
