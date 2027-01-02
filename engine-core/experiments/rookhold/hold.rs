//! Offline static-evaluation trial. No external probes or startup work.
use crate::board::{Board, K, P, R};

static HOLD: &[u8; 24 << 16] = include_bytes!("../draws.bin");

#[inline]
pub(super) fn drawn(b: &Board) -> bool {
    if b.occ[0].count_ones() != 2 || b.occ[1].count_ones() != 2 || b.rights != 0 || b.ep.is_some() {
        return false;
    }
    let side = usize::from(b.pieces[0][P] == 0);
    let pawns = b.pieces[side][P];
    let rook = b.pieces[1 - side][R];
    if pawns == 0 || rook == 0 {
        return false;
    }
    let raw = pawns.trailing_zeros() as usize;
    let flip = 56 * side + 7 * usize::from(raw % 8 >= 4);
    let p = raw ^ flip;
    if !(8..56).contains(&p) {
        return false;
    }
    let us = b.pieces[side][K].trailing_zeros() as usize ^ flip;
    let them = b.pieces[1 - side][K].trailing_zeros() as usize ^ flip;
    let r = rook.trailing_zeros() as usize ^ flip;
    let block = (p / 8 - 1) * 4 + p % 8;
    let id = (((block * 64 + us) * 64 + them) * 64 + r) * 2 + (b.side ^ side);
    HOLD[id >> 3] & (1 << (id & 7)) != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn draws_and_reflections() -> Result<(), &'static str> {
        for fen in [
            "8/r7/8/2P5/8/5K2/8/3k4 w - - 0 3",
            "8/7r/8/5P2/8/2K5/8/4k3 w - - 0 3",
            "3K4/8/5k2/8/2p5/8/R7/8 b - - 0 3",
            "4K3/8/2k5/8/5p2/8/7R/8 b - - 0 3",
        ] {
            assert!(drawn(&Board::from_fen(fen)?), "{fen}");
        }
        Ok(())
    }

    #[test]
    fn turn_material_and_false_positive() -> Result<(), &'static str> {
        for fen in [
            "8/r7/8/2P5/8/5K2/8/3k4 b - - 0 3",
            "8/P7/8/2P5/5r2/8/6K1/3k4 b - - 0 1",
            "8/b7/8/2P5/8/5K2/8/3k4 w - - 0 3",
            "8/r7/8/8/8/5K2/2P5/3k4 b - - 0 3",
            "8/r7/8/8/8/5K2/8/3k4 w - - 0 3",
            "8/8/8/3r4/8/K7/P7/2k5 w - - 0 1",
        ] {
            assert!(!drawn(&Board::from_fen(fen)?), "{fen}");
        }
        Ok(())
    }
}
