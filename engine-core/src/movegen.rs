mod swaps;
pub(crate) use crate::attacks::attacks;
use crate::{
    attacks::{bishop_attacks, rook_attacks, KINGS, KING_LINES, KNIGHTS, PAWNS},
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
        let diagonal = bishop_attacks(king, occ);
        let straight = rook_attacks(king, occ);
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
        let diagonal = bishop_attacks(sq, occ);
        let straight = rook_attacks(sq, occ);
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
            || rook_attacks(i, occ) & (p[R] | p[Q]) != 0
            || bishop_attacks(i, occ) & (p[B] | p[Q]) != 0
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
        available & us[P] & !KING_LINES[k] != 0
    }

    /// A non-king move off every king ray cannot expose our king when it
    /// starts safe. En passant can remove an extra blocker on another square,
    /// so include pawn sources whenever an en passant target exists.
    #[inline(always)]
    pub(crate) fn legality_sources(&self, in_check: bool) -> u64 {
        if in_check {
            return u64::MAX;
        }
        let us = &self.pieces[self.side];
        let king = us[K];
        let pawns = if self.ep.is_some() { us[P] } else { 0 };
        king | KING_LINES[king.trailing_zeros() as usize] | pawns
    }

    /// While in check a non-king reply must capture the lone checker
    /// or interpose on its ray. En passant is handled by the caller.
    pub(crate) fn evasion_targets(&self) -> u64 {
        let king = self.pieces[self.side][K].trailing_zeros() as usize;
        let them = &self.pieces[1 - self.side];
        let occ = self.occupied();
        let diagonal = bishop_attacks(king, occ);
        let straight = rook_attacks(king, occ);
        let bishops = diagonal & (them[B] | them[Q]);
        let rooks = straight & (them[R] | them[Q]);
        let checkers = bishops
            | rooks
            | (PAWNS[self.side][king] & them[P])
            | (KNIGHTS[king] & them[N])
            | (KINGS[king] & them[K]);
        debug_assert_ne!(checkers, 0);
        if !checkers.is_power_of_two() {
            return 0;
        }
        let from = checkers.trailing_zeros() as usize;
        // Collinear, mutually visible sliders share exactly the squares
        // between them when intersecting attacks of the same ray type.
        if bishops != 0 {
            checkers | (diagonal & bishop_attacks(from, occ))
        } else if rooks != 0 {
            checkers | (straight & rook_attacks(from, occ))
        } else {
            checkers
        }
    }

    /// Stop as soon as the first legal candidate is found. A local copy
    /// handles pins, castling, en passant and positions already in check.
    #[inline]
    pub(crate) fn first_legal(&self) -> Option<Move> {
        self.find_pseudo(false, |mv| {
            let mut child = *self;
            let _ = child.make_move(mv);
            !child.checked(self.side)
        })
    }

    #[inline]
    pub(crate) fn generate(&self, tactical: bool, mut emit: impl FnMut(Move)) {
        // The always-false predicate compiles to the original full traversal.
        let _ = self.find_pseudo(tactical, |mv| {
            emit(mv);
            false
        });
    }

    fn find_pseudo(&self, tactical: bool, mut accept: impl FnMut(Move) -> bool) -> Option<Move> {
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
                            let promotion = Move { promote, ..m };
                            if accept(promotion) {
                                return Some(promotion);
                            }
                        }
                    } else if accept(m) {
                        return Some(m);
                    }
                }
            }
        }
        if tactical {
            return None;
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
                    let castle = Move {
                        from,
                        to: base + dest,
                        kind: K,
                        promote: 0,
                    };
                    if accept(castle) {
                        return Some(castle);
                    }
                }
            }
        }
        None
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
        let verify = self.legality_sources(self.in_check());
        self.pseudo_moves(|mv| {
            if verify & (1 << mv.from) != 0 {
                let mut next = *self;
                let _ = next.make_move(mv);
                if next.checked(self.side) {
                    return;
                }
            }
            emit(mv);
        });
    }
    pub fn perft(&mut self, depth: u8) -> u64 {
        if depth == 0 {
            return 1;
        }
        let mut nodes = 0;
        if depth == 1 {
            self.legal_moves(|_| nodes += 1);
        } else {
            self.children(|_, child| nodes += child.perft(depth - 1));
        }
        nodes
    }
}

#[cfg(test)]
mod quiet_tests {
    use super::*;
    use crate::search::victim;

    #[test]
    fn prefilter_keeps_all_legal_quiet_checks() -> Result<(), &'static str> {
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
            let mut b = Board::from_fen(fen)?;
            check(&b);
            b.children(|_, one| {
                check(one);
                one.children(|_, two| check(two));
            });
        }
        assert!(count > 100 && skipped > 1000);
        Ok(())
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

#[cfg(test)]
mod legality_tests {
    use super::*;
    use crate::buffer::{Buffer, MAX_MOVES};

    // Independent of the fast path. Always apply the candidate and inspect
    // the resulting position, including both removed pawns for en passant.
    fn compare(b: &mut Board, depth: u8) {
        let before = *b;
        let mut expected = Buffer::<u16, MAX_MOVES>::new(0);
        before.pseudo_moves(|mv| {
            let undo = b.make_move(mv);
            if !b.checked(before.side) {
                expected.push(mv.code());
                if depth != 0 {
                    compare(b, depth - 1);
                }
            }
            b.unmake_move(undo);
        });
        let mut actual = Buffer::<u16, MAX_MOVES>::new(0);
        b.legal_moves(|mv| actual.push(mv.code()));
        assert_eq!(&actual[..], &expected[..], "{before}");
        assert_eq!(*b, before);
    }

    #[test]
    fn legal_moves_match_full_make_and_check() -> Result<(), &'static str> {
        for fen in [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
            "4k3/8/8/r4pPK/8/8/8/8 w - f6 0 2",
            "8/8/8/8/R4Ppk/8/8/4K3 b - f3 0 2",
            "4k3/8/8/3pP3/4K3/8/8/8 w - d6 0 2",
            "k7/8/4b3/3pP3/8/1K6/8/8 w - d6 0 2",
            "4r1k1/8/8/8/1b6/8/8/R3K2R w KQ -",
            "4k3/8/8/8/8/8/7p/4K1R1 b - -",
            "4k3/8/8/8/7b/6P1/8/4K3 w - -",
            "k5r1/8/8/8/8/8/8/4K2R w K -",
        ] {
            compare(&mut Board::from_fen(fen)?, 2);
        }
        Ok(())
    }
}
