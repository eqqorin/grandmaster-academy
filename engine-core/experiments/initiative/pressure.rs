// Compute threats using existing mobility masks. A square covered only by
// the defending king can still be a safe checking square for a protected
// piece. Treat pawn and minor defenses conservatively.
#[inline]
fn pressure(b: &Board, us: usize, a: Control, d: Control) -> i32 {
    if b.pieces[us][Q] == 0 {
        return 0;
    }
    let king = b.pieces[1 - us][K].trailing_zeros() as usize;
    let occ = b.occ[0] | b.occ[1];
    let ring = attacks(K, king, 0);
    let weak = !d.all | (a.twice & !(d.twice | d.pawn | d.minor | d.rook));
    let safe = weak & !b.occ[us];
    let diag = attacks(B, king, occ);
    let straight = attacks(R, king, occ);
    let major = safe & ((a.queen & (diag | straight)) | (a.rook & straight));
    let minor = safe & ((a.knight & attacks(N, king, 0)) | (a.bishop & diag));
    let exposed = (ring & a.all & weak).count_ones() as i32;
    let checks = (major | minor).count_ones() as i32;
    let contact = (ring & major & a.twice).count_ones() as i32;
    let support = (ring & a.twice).count_ones() as i32;
    (22 * checks + 30 * contact + 10 * exposed + 8 * support).min(150)
}
