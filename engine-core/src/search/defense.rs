//! King danger in middlegames with an absolute pin or a pawn storm.
use super::{Board, B, K, N, P, Q, R};
use crate::attacks::{attacks, KNIGHTS};
use crate::movegen::pop;

const fn wings() -> [u64; 8] {
    let mut masks = [0; 8];
    let mut i = 0;
    while i < 8 {
        if i < 3 {
            masks[i] = 0x0707_0707_0707_0707;
        }
        if i > 4 {
            masks[i] = 0xe0e0_e0e0_e0e0_e0e0;
        }
        i += 1;
    }
    masks
}
const WINGS: [u64; 8] = wings();

#[inline(always)]
fn pins(b: &Board, side: usize) -> i32 {
    let us = &b.pieces[side];
    let them = &b.pieces[1 - side];
    let king = us[K].trailing_zeros() as usize;
    let occ = b.occupied();
    let diagonal = attacks(B, king, occ);
    let straight = attacks(R, king, occ);
    let mut blockers = (diagonal | straight) & (us[N] | us[B]);
    let mut penalty = 0;
    while blockers != 0 {
        let sq = pop(&mut blockers);
        let bit = 1u64 << sq;
        let (kind, sliders, seen) = if bit & diagonal != 0 {
            (B, them[B] | them[Q], diagonal)
        } else {
            (R, them[R] | them[Q], straight)
        };
        // Only count sliders newly visible when this one blocker leaves.
        let revealed = attacks(kind, king, occ ^ bit) & !seen;
        if revealed & sliders != 0 {
            penalty += 24 + 24 * i32::from(KNIGHTS[sq] & them[N] != 0);
        }
    }
    penalty
}

#[inline(always)]
fn storm(b: &Board, side: usize) -> i32 {
    let us = &b.pieces[side];
    let them = &b.pieces[1 - side];
    let king = us[K].trailing_zeros() as usize;
    if king / 8 != 7 * side {
        return 0;
    }
    let wing = WINGS[king & 7];
    let pawns = them[P] & wing;
    // Normalize to White defending. Count attacks on ranks two to five,
    // with extra weight on ranks two and three.
    let advanced = if side == 0 { pawns } else { pawns.swap_bytes() };
    let attackers = (advanced & 0x0000_00ff_ffff_ff00).count_ones() as i32;
    if attackers == 0 {
        return 0;
    }
    let shield = wing & (0xff << (8 + side * 40));
    let holes = (shield & !us[P]).count_ones() as i32;
    let close = (advanced & 0x00ff_ff00).count_ones() as i32;
    let flank = (us[Q].trailing_zeros() as usize & 7).abs_diff(king & 7);
    16 * attackers + 48 * holes + 24 * close + 24 * flank.saturating_sub(2) as i32
}

#[inline(always)]
pub(super) fn applies(b: &Board) -> bool {
    b.occupied().count_ones() >= 20
        && b.pieces.iter().all(|army| army[Q] != 0 && army[R] != 0)
        && (0..2).any(|s| pins(b, s) != 0 || storm(b, s) != 0)
}

#[inline(always)]
pub(super) fn adjustment(b: &Board) -> i32 {
    if b.pieces[0][Q] == 0 || b.pieces[1][Q] == 0 {
        return 0;
    }
    let danger = |side: usize| {
        let army = &b.pieces[side];
        // A queen excursion is especially costly while the king is still
        // on a central home square and the opponent can gain a tempo.
        let central = army[K] & (0x18u64 << (56 * side)) != 0;
        let home = 0xffffu64 << (48 * side);
        let exposed = central && (army[Q] & !home) != 0;
        72 * i32::from(exposed) + pins(b, side) + storm(b, side)
    };
    danger(1 - b.side) - danger(b.side)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pin_requires_one_blocker_and_the_correct_slider() -> Result<(), &'static str> {
        for (fen, penalty) in [
            ("4k3/8/8/8/1b6/2N5/8/4K3 w - -", 24),
            ("4k3/8/8/8/1r6/2N5/8/4K3 w - -", 0),
            ("4k3/8/8/8/1q6/2N5/3B4/4K3 w - -", 0),
            ("4k3/8/8/8/1q2n3/2N5/8/4K3 w - -", 48),
            ("k3r3/8/8/8/8/4B3/8/4K3 w - -", 24),
            ("k3r3/8/8/8/8/4P3/8/4K3 w - -", 0),
        ] {
            assert_eq!(pins(&Board::from_fen(fen)?, 0), penalty, "{fen}");
        }
        Ok(())
    }

    #[test]
    fn mirror_and_side_to_move_preserve_relative_danger() -> Result<(), &'static str> {
        for (fen, mirror) in [
            (
                "r2qkbnr/ppp1p1pp/2n5/1B1pNb2/3Pp3/2P5/PP3PPP/RNBQK2R b KQkq - 1 7",
                "rnbqk2r/pp3ppp/2p5/3pP3/1b1PnB2/2N5/PPP1P1PP/R2QKBNR w KQkq - 1 7",
            ),
            (
                "r2q1rk1/4bppp/p1n1pn2/1p1p2B1/3P4/2N2Q1P/PPP1BPP1/1K1RR3 w - - 4 14",
                "1k1rr3/ppp1bpp1/2n2q1p/3p4/1P1P2b1/P1N1PN2/4BPPP/R2Q1RK1 b - - 4 14",
            ),
        ] {
            let mut b = Board::from_fen(fen)?;
            let m = Board::from_fen(mirror)?;
            assert!(applies(&b) && applies(&m));
            assert!(adjustment(&b) < 0);
            assert_eq!(adjustment(&b), adjustment(&m));
            b.side ^= 1;
            assert_eq!(adjustment(&b), -adjustment(&m));
        }
        Ok(())
    }

    #[test]
    fn shield_gaps_only_count_with_a_storm_and_queens() -> Result<(), &'static str> {
        for (fen, cost) in [
            ("4k2q/8/1p6/8/8/P7/1PP5/1K1Q4 w - -", 0),
            ("4k2q/8/8/1p6/8/8/PPP5/1K1Q4 w - -", 16),
            ("4k2q/8/8/1p6/8/P7/1PP5/1K1Q4 w - -", 64),
            ("4k2q/8/8/8/8/Pp6/1PP5/1K1Q4 w - -", 88),
            ("4k2q/8/8/6p1/8/P7/1PP5/1K1Q4 w - -", 0),
        ] {
            let b = Board::from_fen(fen)?;
            assert_eq!(storm(&b, 0), cost);
            assert!(!applies(&b));
        }
        let b = Board::from_fen("4k3/8/8/1p6/8/P7/1PP5/1K1Q4 w - -")?;
        assert_eq!(adjustment(&b), 0);
        Ok(())
    }
}
