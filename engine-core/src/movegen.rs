mod swaps;
pub(crate) use crate::attacks::attacks;
use crate::{
    attacks::{slides, KINGS, KNIGHTS, PAWNS, RAYS},
    board::*,
    Move,
};

#[inline(always)]
pub(crate) fn pop(bits: &mut u64) -> usize {
    let i = bits.trailing_zeros();
    *bits &= *bits - 1;
    i as usize
}

// A conservative prefilter for quiet moves at non-check nodes. A quiet
// check must land on a direct checking square, move a first blocker off
// a ray, or castle. Suspects still go through the exact post-move test.
pub(crate) struct QuietChecks {
    direct: [u64; 6],
    blockers: u64,
}
impl QuietChecks {
    pub(crate) fn new(b: &Board) -> Self {
        let king = b.pieces[1 - b.side][K].trailing_zeros() as usize;
        let occ = b.occupied();
        let diagonal = slides(king, occ, 4..8);
        let straight = slides(king, occ, 0..4);
        Self {
            direct: [
                PAWNS[1 - b.side][king],
                KNIGHTS[king],
                diagonal,
                straight,
                diagonal | straight,
                u64::MAX,
            ],
            blockers: (diagonal | straight) & b.occ[b.side],
        }
    }
    #[inline]
    pub(crate) fn possible(&self, mv: Move) -> bool {
        self.blockers & (1 << mv.from) != 0 || self.direct[mv.kind] & (1 << mv.to) != 0
    }
}

impl Board {
    /// All attackers of a square, grouped in least-valuable-first order.
    /// Rebuilding the rays after a swap uncovers sliders behind the attacker.
    pub(crate) fn attackers_to(&self, sq: usize) -> [u64; 6] {
        let p = &self.pieces[self.side];
        let occ = self.occupied();
        let diagonal = slides(sq, occ, 4..8);
        let straight = slides(sq, occ, 0..4);
        [
            PAWNS[1 - self.side][sq] & p[P],
            KNIGHTS[sq] & p[N],
            diagonal & p[B],
            straight & p[R],
            (diagonal | straight) & p[Q],
            KINGS[sq] & p[K],
        ]
    }

    fn attacked(&self, i: usize, by: usize) -> bool {
        let p = &self.pieces[by];
        let occ = self.occupied();
        PAWNS[1 - by][i] & p[P] != 0
            || KNIGHTS[i] & p[N] != 0
            || KINGS[i] & p[K] != 0
            || slides(i, occ, 0..4) & (p[R] | p[Q]) != 0
            || slides(i, occ, 4..8) & (p[B] | p[Q]) != 0
    }
    pub(crate) fn checked(&self, c: usize) -> bool {
        self.attacked(self.pieces[c][K].trailing_zeros() as usize, 1 - c)
    }
    pub(crate) fn has_legal_ep(&self, to: usize) -> bool {
        let mut pawns = PAWNS[1 - self.side][to] & self.pieces[self.side][P];
        while pawns != 0 {
            let mut next = *self;
            let _ = next.make_move(Move {
                from: pop(&mut pawns),
                to,
                kind: P,
                promote: 0,
            });
            if !next.checked(self.side) {
                return true;
            }
        }
        false
    }
    pub fn in_check(&self) -> bool {
        self.checked(self.side)
    }

    /// Stream candidates directly to the caller. No move-list allocations.
    pub fn pseudo_moves(&self, emit: impl FnMut(Move)) {
        self.generate(false, emit)
    }

    // A pawn outside the king's slider rays cannot be pinned. When not
    // in check a free single push proves we're not stalemated.
    pub(crate) fn free_push(&self) -> bool {
        let us = &self.pieces[self.side];
        let k = us[K].trailing_zeros() as usize;
        let empty = !self.occupied();
        let available = if self.side == 0 {
            empty >> 8
        } else {
            empty << 8
        };
        let mut pawns = available & us[P];
        if pawns == 0 {
            return false;
        }
        for ray in &RAYS {
            pawns &= !ray[k];
        }
        pawns != 0
    }

    pub(crate) fn generate(&self, tactical: bool, mut emit: impl FnMut(Move)) {
        let c = self.side;
        let enemy = 1 - c;
        let occ = self.occupied();
        let allowed = !(self.occ[c] | self.pieces[enemy][K]);
        for kind in 0..6 {
            let mut sources = self.pieces[c][kind];
            while sources != 0 {
                let from = pop(&mut sources);
                let mut targets = match kind {
                    P => {
                        let mut t =
                            PAWNS[c][from] & (self.occ[enemy] | self.ep.map_or(0, |i| 1 << i));
                        let one = if c == 0 { from + 8 } else { from - 8 };
                        if (!tactical || !(8..56).contains(&one)) && occ & (1 << one) == 0 {
                            t |= 1 << one;
                            if from / 8 == [1, 6][c] {
                                let two = if c == 0 { from + 16 } else { from - 16 };
                                t |= (1 << two) & !occ;
                            }
                        }
                        t
                    }
                    _ => {
                        attacks(kind, from, occ) & if tactical { self.occ[enemy] } else { u64::MAX }
                    }
                } & allowed;
                while targets != 0 {
                    let to = pop(&mut targets);
                    let m = Move {
                        from,
                        to,
                        kind,
                        promote: 0,
                    };
                    if kind == P && !(8..56).contains(&to) {
                        for promote in N..=Q {
                            emit(Move { promote, ..m })
                        }
                    } else {
                        emit(m)
                    }
                }
            }
        }
        if tactical {
            return;
        }
        // Check the origin and transit here. Destination is checked after moving both pieces.
        let base = c * 56;
        let from = base + 4;
        let rights = self.rights >> (2 * c);
        if rights & 3 != 0 && self.pieces[c][K] == 1 << from && !self.checked(c) {
            for (flag, rook, empty, via, dest) in [(1, 7, 0x60u64, 5, 6), (2, 0, 0x0e, 3, 2)] {
                if rights & flag != 0
                    && self.pieces[c][R] & (1 << (base + rook)) != 0
                    && occ & (empty << base) == 0
                    && !self.attacked(base + via, enemy)
                {
                    emit(Move {
                        from,
                        to: base + dest,
                        kind: K,
                        promote: 0,
                    })
                }
            }
        }
    }
    fn children(&mut self, mut visit: impl FnMut(Move, &mut Board)) {
        let parent = *self;
        parent.pseudo_moves(|m| {
            let undo = self.make_move(m);
            if !self.checked(parent.side) {
                visit(m, self)
            }
            self.unmake_move(undo);
        })
    }
    pub fn legal_moves(&mut self, mut emit: impl FnMut(Move)) {
        self.children(|m, _| emit(m))
    }
    pub fn perft(&mut self, depth: u8) -> u64 {
        if depth == 0 {
            return 1;
        }
        let mut nodes = 0;
        self.children(|_, child| {
            nodes += if depth == 1 {
                1
            } else {
                child.perft(depth - 1)
            }
        });
        nodes
    }
}

#[cfg(test)]
mod quiet_tests {
    use super::*;
    use crate::search::victim;

    #[test]
    fn prefilter_keeps_all_legal_quiet_checks() {
        let mut count = 0;
        let mut skipped = 0;
        let mut check = |b: &Board| {
            assert!(!b.checked(1 - b.side));
            let hints = QuietChecks::new(b);
            b.pseudo_moves(|mv| {
                if victim(b, mv).is_some() || mv.promote != 0 {
                    return;
                }
                let mut child = *b;
                let _ = child.make_move(mv);
                if !child.checked(b.side) && child.in_check() {
                    assert!(hints.possible(mv), "{} {}", b.to_fen(), mv.uci());
                    count += 1;
                }
                if !hints.possible(mv) {
                    skipped += 1;
                }
            });
        };
        for fen in [
            "5k2/8/8/8/8/8/8/4K2R w K -",
            "4k3/8/8/8/4N3/8/8/K3R3 w - -",
            "4k3/8/3P4/8/8/8/5B2/4K3 w - -",
            "r3k2r/8/8/3pP3/8/8/8/R3K2R b KQkq -",
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -",
        ] {
            let mut b = Board::from_fen(fen).unwrap();
            check(&b);
            b.children(|_, one| {
                check(one);
                one.children(|_, two| check(two));
            });
        }
        assert!(count > 100 && skipped > 1000);
    }
}

#[cfg(test)]
mod perft_tests {
    use super::*;

    // One ply beyond tests/perft.rs. Reference positions 1 and 2 at
    // https://www.chessprogramming.org/Perft_Results
    #[test]
    fn deep_reference_positions() -> Result<(), &'static str> {
        for (fen, depth, expected) in [
            (
                "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
                6,
                119_060_324,
            ),
            (
                "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
                5,
                193_690_690,
            ),
        ] {
            let mut board = Board::from_fen(fen)?;
            let original = board;
            let nodes = board.perft(depth);
            if nodes != expected {
                board.children(|mv, child| eprintln!("{}: {}", mv.uci(), child.perft(depth - 1)));
            }
            assert_eq!(nodes, expected, "{fen} at depth {depth}");
            assert_eq!(board, original);
        }
        Ok(())
    }
}
