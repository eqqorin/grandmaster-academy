//! Static exchanges for move ordering. During a swap every arrival is on
//! the same square. All other occupied squares still have their original
//! occupants, so no board copies, hashes or move clocks are needed.
use super::*;
use crate::search::VALUE;

impl Board {
    pub(crate) fn swap_score(&self, mv: Move, captured: usize) -> i32 {
        let mut live = (self.occ[0] | self.occ[1]) & !(1 << mv.from) & !(1 << mv.to);
        if mv.kind == P && self.ep == Some(mv.to) {
            live &= !(1 << (mv.to ^ 8));
        }
        let placed = if mv.promote == 0 { mv.kind } else { mv.promote };
        VALUE[captured] + VALUE[mv.promote]
            - VALUE[P]
            - self.recapture(mv.to, live, 1 - self.side, placed)
    }

    fn recapture(&self, sq: usize, live: u64, side: usize, target: usize) -> i32 {
        if target == K {
            return 0;
        }
        let us = &self.pieces[side];
        let them = &self.pieces[1 - side];
        let mut diag = 0;
        let mut straight = 0;
        for kind in P..=K {
            let mask = match kind {
                P => PAWNS[1 - side][sq],
                N => KNIGHTS[sq],
                B => {
                    diag = bishop_attacks(sq, live);
                    diag
                }
                R => {
                    straight = rook_attacks(sq, live);
                    straight
                }
                Q => diag | straight,
                _ => KINGS[sq],
            };
            let mut sources = mask & live & us[kind];
            while sources != 0 {
                let from = pop(&mut sources);
                let next = live ^ (1 << from);
                // The captured piece disappears before checking for pins.
                // The new piece on sq may itself shield the king.
                let king = if kind == K {
                    sq
                } else {
                    us[K].trailing_zeros() as usize
                };
                let occ = next | (1 << sq);
                if next
                    & (PAWNS[side][king] & them[P]
                        | KNIGHTS[king] & them[N]
                        | KINGS[king] & them[K])
                    != 0
                    || next & rook_attacks(king, occ) & (them[R] | them[Q]) != 0
                    || next & bishop_attacks(king, occ) & (them[B] | them[Q]) != 0
                {
                    continue;
                }
                let promotion = kind == P && !(8..56).contains(&sq);
                let placed = if promotion { Q } else { kind };
                let gain = VALUE[target] + VALUE[placed] - VALUE[kind];
                return (gain - self.recapture(sq, next, 1 - side, placed)).max(0);
            }
        }
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::buffer::{Buffer, MAX_MOVES};
    use crate::search::victim;

    #[test]
    fn swaps_match_full_board_recaptures() -> Result<(), &'static str> {
        let mut moves = Buffer::<Move, MAX_MOVES>::new(Move::EMPTY);
        let mut random = 317u64;
        let mut total = 0;
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -",
            "r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6",
            "1r4k1/P7/8/8/8/8/6p1/4K2R w K -",
            "4k3/8/8/8/2Pp4/8/8/4K3 b - c3",
            "4k3/4n3/8/5p2/6P1/8/8/4R1K1 w - -",
            "3rk3/3q4/3r4/3p4/4P3/3R4/3Q4/3RK3 w - -",
        ] {
            for _ in 0..24 {
                let mut board = Board::from_fen(fen)?;
                for _ in 0..100 {
                    board.pseudo_moves(|mv| {
                        if let Some(taken) = victim(&board, mv) {
                            let mut child = board;
                            let _ = child.make_move(mv);
                            let old =
                                VALUE[taken] + VALUE[mv.promote] - VALUE[P] - child.see(mv.to);
                            assert_eq!(
                                board.swap_score(mv, taken),
                                old,
                                "{} {}",
                                board.to_fen(),
                                mv.uci()
                            );
                            total += 1;
                        }
                    });
                    moves.clear();
                    board.legal_moves(|m| moves.push(m));
                    if moves.is_empty() {
                        break;
                    }
                    random = random.wrapping_mul(6364136223846793005).wrapping_add(1);
                    let _ = board.make_move(moves[(random >> 32) as usize % moves.len()]);
                }
            }
        }
        assert!(total > 10000, "{total}");
        Ok(())
    }
}
