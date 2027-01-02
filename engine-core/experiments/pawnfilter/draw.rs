//! Offline diagnostic only. Restrict the draw oracle to one four-man
//! material class. It never receives the five-man question or its answer.
use crate::board::{Board, K, P, R};
use std::sync::Once;

extern "C" {
    fn prepare_table() -> i32;
    fn raw_wdl(w: u64, b: u64, k: u64, r: u64, bishop: u64, n: u64, p: u64, side: u32) -> u32;
}

pub(super) fn drawn(b: &Board) -> bool {
    if b.occ[0].count_ones() != 2 || b.occ[1].count_ones() != 2
        || b.pieces[0][P] == 0 || b.pieces[1][R] == 0
        || b.rights != 0 || b.ep.is_some()
    {
        return false;
    }
    static INIT: Once = Once::new();
    INIT.call_once(|| {
        // SAFETY: Local single-threaded driver, initialized once. The
        // caller has already checked all file hashes and frozen the env.
        assert_eq!(unsafe { prepare_table() }, 1);
    });
    let [w, black] = b.pieces;
    // SAFETY: The offline Fathom bridge takes only integer values.
    // Both sides have one king and exactly the indicated other piece.
    let answer = unsafe {
        raw_wdl(b.occ[0], b.occ[1], w[K] | black[K], black[R], 0, 0, w[P], b.side as u32)
    };
    assert!(answer <= 4);
    answer == 2
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn draw_probe_is_material_limited() -> Result<(), &'static str> {
        // After 1...Ra4 2.Kf3 Rxa7.
        let b = Board::from_fen("8/r7/8/2P5/8/5K2/8/3k4 w - - 0 3")?;
        assert!(drawn(&b), "missed four-piece draw");
        for fen in [
            "8/P7/8/2P5/5r2/8/6K1/3k4 b - - 0 1",
            "8/b7/8/2P5/8/5K2/8/3k4 w - - 0 3",
            "8/r7/8/8/8/5K2/2P5/3k4 b - - 0 1",
            "8/r7/8/8/8/5K2/8/3k4 w - - 0 3",
        ] {
            assert!(!drawn(&Board::from_fen(fen)?));
        }
        Ok(())
    }
}
