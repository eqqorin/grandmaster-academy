//! Estimate vulnerability on central files before the king reaches shelter.
use super::*;

#[inline]
fn risk(b: &Board, c: usize) -> i32 {
    let us = &b.pieces[c];
    let them = &b.pieces[1 - c];
    let center = FILE_A * 24;
    if us[K] & center == 0 || them[Q] == 0 || them[R] == 0 {
        return 0;
    }
    let sq = us[K].trailing_zeros() as usize;
    let file = FILE_A << (sq % 8);
    let adjacent_file = center ^ file;
    let first = forward(us[K], c);
    let second = forward(first, c);
    let pawns = (us[P] | them[P]) & (file | adjacent_file);
    let soft = (us[P] & (first | second) == 0) as i32;
    let open = (pawns & file == 0) as i32;
    let flank = (pawns & adjacent_file == 0) as i32;
    let occupied = ((them[Q] | them[R]) & file != 0) as i32;
    // A distant pawn still blocks the line. A piece or back-rank pawn
    // can be pinned when an enemy rook or queen occupies the open file.
    soft * 12 + open * (22 + occupied * 22) + flank * 9
}

pub(super) fn adjust(b: &Board, score: i32, phase: i32) -> i32 {
    score + (risk(b, 1 - b.side) - risk(b, b.side)) * phase.min(MAX_PHASE) / MAX_PHASE
}
