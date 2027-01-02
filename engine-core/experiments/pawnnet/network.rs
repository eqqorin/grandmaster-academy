//! Fixed-size king/pawn inference, separate from the analysis breakdown.
use super::{pop, Board, K, P};

mod parameters {
    include!("weights.rs");
}
use parameters::{BIAS, DIV, OUT, WEIGHTS};

#[inline]
pub(super) fn kings(b: &Board) -> [u8; 2] {
    [b.pieces[0][K].trailing_zeros() as u8, b.pieces[1][K].trailing_zeros() as u8]
}

#[inline(always)]
fn add(acc: &mut [i16; 32], index: usize) {
    for (unit, weight) in acc.iter_mut().zip(&WEIGHTS[index]) {
        *unit += weight;
    }
}

#[inline]
fn view(b: &Board, side: usize, king: [u8; 2]) -> [i16; 32] {
    // At most 16 pawns, two kings and a bias, each bounded by 768.
    let mut acc = BIAS;
    let flip = (56 * side) ^ if king[side] & 4 != 0 { 7 } else { 0 };
    add(&mut acc, 96 + (usize::from(king[side]) ^ flip));
    add(&mut acc, 160 + (usize::from(king[1 - side]) ^ flip));
    for other in 0..2 {
        let mut bits = b.pieces[other ^ side][P];
        while bits != 0 {
            let sq = pop(&mut bits) ^ flip;
            add(&mut acc, other * 48 + sq - 8);
        }
    }
    acc
}

pub(super) fn forward(b: &Board) -> i32 {
    let king = kings(b);
    let a = view(b, 0, king);
    let z = view(b, 1, king);
    let mut sum = 0;
    for i in 0..32 {
        let x = a[i].clamp(0, 127) - z[i].clamp(0, 127);
        sum += i32::from(x) * i32::from(OUT[i]);
    }
    (sum / DIV).clamp(-60, 60)
}
