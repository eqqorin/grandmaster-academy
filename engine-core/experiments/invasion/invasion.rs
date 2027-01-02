//! Search quiet attacks on the king's cover before ordinary history moves.
//! A geometric candidate only changes search effort. Never change its score.
use super::{Board, Move, B, K, P, Q, R};

const DIAGONAL: u8 = 1;
const STRAIGHT: u8 = 2;
pub(super) const BONUS: i32 = 80_000;

const fn lines() -> ([[u64; 64]; 64], [[u8; 64]; 64]) {
    let mut between = [[0u64; 64]; 64];
    let mut kind = [[0u8; 64]; 64];
    let mut a = 0;
    while a < 64 {
        let mut b = 0;
        while b < 64 {
            let dx = (b % 8) as i32 - (a % 8) as i32;
            let dy = (b / 8) as i32 - (a / 8) as i32;
            let diag = dx.abs() == dy.abs();
            if dx.abs() <= 4
                && dy.abs() <= 4
                && (diag || dx == 0 || dy == 0)
                && (dx.abs() >= 2 || dy.abs() >= 2)
            {
                let step = 8 * dy.signum() + dx.signum();
                let mut s = a as i32 + step;
                while s != b as i32 {
                    between[a][b] |= 1u64 << s;
                    s += step;
                }
                kind[a][b] = if diag { DIAGONAL } else { STRAIGHT };
            }
            b += 1;
        }
        a += 1;
    }
    (between, kind)
}
static RAYS: ([[u64; 64]; 64], [[u8; 64]; 64]) = lines();

#[inline]
pub(super) fn attacks_cover(b: &Board, mv: Move) -> bool {
    if mv.promote != 0 || !matches!(mv.kind, P | B | R | Q) {
        return false;
    }
    let us = &b.pieces[b.side];
    if us[Q] | us[R] == 0 {
        return false;
    }
    let them = &b.pieces[1 - b.side];
    let king = them[K].trailing_zeros() as usize;
    if mv.kind == P {
        // A break against a pawn on the king's or an adjacent file,
        // including a shield that has already moved one step forward.
        if !(8..56).contains(&mv.to) {
            return false;
        }
        let rank = if b.side == 0 {
            mv.to / 8 + 1
        } else {
            mv.to / 8 - 1
        };
        if rank.abs_diff(king / 8) > 2 {
            return false;
        }
        let file = mv.to % 8;
        let zone = ((7u16 << (king % 8)) >> 1) & 255;
        let hits = ((5u16 << file) >> 1) & zone;
        return (u64::from(hits) << (8 * rank)) & them[P] != 0;
    }
    let ray = RAYS.1[king][mv.to];
    if ray == 0 || (mv.kind == B && ray != DIAGONAL) || (mv.kind == R && ray != STRAIGHT) {
        return false;
    }
    // Vacate the origin first. Moving away on the same line adds no pressure.
    let mask = RAYS.0[king][mv.to];
    if mask & (1 << mv.from) != 0 {
        return false;
    }
    let screen = mask & (b.occ[0] | b.occ[1]);
    screen.is_power_of_two() && screen & (us[P] | them[P] | us[K]) == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn marked(fen: &str, uci: &str) -> Result<bool, &'static str> {
        let board = Board::from_fen(fen)?;
        let mut probe = board;
        let mut result = None;
        probe.legal_moves(|mv| {
            if mv.uci() == uci {
                result = Some(attacks_cover(&board, mv));
            }
        });
        result.ok_or("missing legal move")
    }

    #[test]
    fn pawn_contact_is_local_and_does_not_wrap() -> Result<(), &'static str> {
        assert!(marked("k7/1p6/8/P7/8/8/8/6KR w - - 0 1", "a5a6")?);
        assert!(marked("6kr/8/8/8/p7/8/1P6/K7 b - - 0 1", "a4a3")?);
        assert!(!marked("6k1/7p/8/P7/8/8/8/6KR w - - 0 1", "a5a6")?);
        assert!(!marked("6k1/1p6/8/P7/8/8/8/6KR w - - 0 1", "a5a6")?);
        Ok(())
    }

    #[test]
    fn pin_and_battery_need_one_non_pawn_screen() -> Result<(), &'static str> {
        assert!(marked("5k2/8/3n4/8/1B6/8/8/R5K1 w - - 0 1", "b4c5")?);
        assert!(marked("5k2/8/3R4/8/1B6/8/8/R5K1 w - - 0 1", "b4c5")?);
        assert!(!marked("5k2/8/3p4/8/1B6/8/8/R5K1 w - - 0 1", "b4c5")?);
        assert!(!marked("5k2/4r3/3n4/8/1B6/8/8/R5K1 w - - 0 1", "b4c5")?);
        assert!(!marked("5k2/8/3n4/2B5/8/8/8/R5K1 w - - 0 1", "c5b4")?);
        assert!(marked("7k/7n/8/5R2/8/8/8/K7 w - - 0 1", "f5h5")?);
        assert!(!marked("7k/8/8/5R2/8/8/8/K7 w - - 0 1", "f5h5")?);
        Ok(())
    }
}
