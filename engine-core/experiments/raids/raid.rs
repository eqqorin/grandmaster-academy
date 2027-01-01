#[inline]
fn queen_raid(b: &Board, mv: Move, ply: usize, check: bool) -> bool {
    ply == 0
        && !check
        && mv.kind == Q
        && (mv.to ^ (56 * b.side)) >= 40
        && b.pieces[1 - b.side][P] & (1u64 << mv.to) != 0
        && b.pieces[1 - b.side][Q] != 0
        && b.pieces[1 - b.side][R] != 0
}
