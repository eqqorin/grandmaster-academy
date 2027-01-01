//! Tactical hints only. An attacked rook is not a score, and a checking
//! knight can still be pinned or captured. Search verifies each candidate.
use super::*;
use crate::movegen::attacks;

#[inline]
pub(super) fn checking_fork(b: &Board, mv: Move) -> bool {
    if mv.kind != N {
        return false;
    }
    let enemy = &b.pieces[1 - b.side];
    let attacked = attacks(N, mv.to, 0);
    attacked & enemy[K] != 0 && attacked & (enemy[R] | enemy[Q]) != 0
}

#[cfg(any(test, feature = "opening-balance"))]
/// Called after a legal quiet move. A stationary slider must
/// check the king, and the knight must attack another non-pawn piece.
/// The extra search determines whether the defender can save both.
#[inline(always)]
pub(super) fn discovered_attack(child: &Board, mv: Move) -> bool {
    if mv.kind != N {
        return false;
    }
    let them = &child.pieces[child.side];
    let king = them[K].trailing_zeros() as usize;
    if crate::attacks::KING_LINES[king] & (1 << mv.from) == 0
        || attacks(N, mv.to, 0) & (them[N] | them[B] | them[R] | them[Q]) == 0
    {
        return false;
    }
    let us = &child.pieces[1 - child.side];
    let occ = child.occupied();
    attacks(R, king, occ) & (us[R] | us[Q]) != 0 || attacks(B, king, occ) & (us[B] | us[Q]) != 0
}

#[cfg(feature = "fork-frontier")]
pub(super) fn append(b: &Board, moves: &mut Buffer<Candidate, MAX_MOVES>) {
    use crate::movegen::pop;
    let mut knights = b.pieces[b.side][N];
    let enemy = &b.pieces[1 - b.side];
    if knights == 0 || enemy[Q] | enemy[R] == 0 {
        return;
    }
    let checking = attacks(N, enemy[K].trailing_zeros() as usize, 0) & !(b.occ[0] | b.occ[1]);
    while knights != 0 && checking != 0 {
        let from = pop(&mut knights);
        let mut squares = attacks(N, from, 0) & checking;
        while squares != 0 {
            let mv = Move {
                from,
                to: pop(&mut squares),
                kind: N,
                promote: 0,
            };
            if checking_fork(b, mv) {
                // Appended after noisy moves. No duplicate capture or promotion.
                moves.push(Candidate::new(mv, 0, true, false));
            }
        }
    }
}

#[cfg(all(test, feature = "fork-frontier"))]
mod tests {
    use super::*;
    #[test]
    fn only_empty_checking_jumps_against_a_major_piece() {
        for (fen, expected) in [
            ("8/8/3r4/k3N2K/8/8/1P6/8 w - - 0 1", "e5c4"),
            ("8/1p6/8/8/K3n2k/3Q4/8/8 b - - 0 1", "e4c5"),
            ("8/8/3r4/k3N2K/2b5/8/1P6/8 w - - 0 1", ""),
            ("8/8/3b4/k3N2K/8/8/1P6/8 w - - 0 1", ""),
        ] {
            let b = Board::from_fen(fen).unwrap();
            let mut found = Buffer::new(Candidate::default());
            append(&b, &mut found);
            assert_eq!(
                found.iter().map(|c| c.mv().uci()).collect::<String>(),
                expected
            );
        }
    }
}
