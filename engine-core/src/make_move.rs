use crate::{board::*, tt};

// One undo record lives in each recursive stack frame.
#[must_use]
pub struct Undo(Board);
#[derive(Copy, Clone, Debug)]
pub struct Move {
    pub(crate) from: usize,
    pub(crate) to: usize,
    pub(crate) kind: usize,
    pub(crate) promote: usize,
}
impl Move {
    // Padding for fixed arrays only. Never emit or play this value.
    pub(crate) const EMPTY: Self = Self {
        from: 0,
        to: 0,
        kind: P,
        promote: 0,
    };

    /// The fifth byte is only part of the token for a promotion.
    pub(crate) fn uci_bytes(self) -> ([u8; 5], usize) {
        (
            [
                b'a' + (self.from % 8) as u8,
                b'1' + (self.from / 8) as u8,
                b'a' + (self.to % 8) as u8,
                b'1' + (self.to / 8) as u8,
                b" nbrq"[self.promote],
            ],
            4 + usize::from(self.promote != 0),
        )
    }

    pub fn matches_uci(self, token: &str) -> bool {
        let (bytes, len) = self.uci_bytes();
        token.as_bytes() == &bytes[..len]
    }

    pub fn uci(self) -> String {
        let (bytes, len) = self.uci_bytes();
        bytes[..len].iter().copied().map(char::from).collect()
    }
}
fn revoke(i: usize) -> u8 {
    match i {
        0 => 2,
        4 => 3,
        7 => 1,
        56 => 8,
        60 => 12,
        63 => 4,
        _ => 0,
    }
}
impl Board {
    /// Apply a generated move for this position, including pseudo-legal moves.
    pub fn make_move(&mut self, m: Move) -> Undo {
        self.apply_move(m, |_, _, _, _| {})
    }
    #[inline]
    pub(crate) fn apply_move(
        &mut self,
        m: Move,
        mut feature: impl FnMut(usize, usize, usize, bool),
    ) -> Undo {
        let undo = Undo(*self);
        let c = self.side;
        let enemy = 1 - c;
        self.key ^= tt::state(self.rights, self.ep) ^ tt::side_key();
        let from = 1u64 << m.from;
        let to = 1u64 << m.to;
        let capture = if m.kind == P && self.ep == Some(m.to) {
            1u64 << (m.to ^ 8)
        } else {
            to
        };
        let takes = self.occ[enemy] & capture != 0;
        if takes {
            self.occ[enemy] ^= capture;
            for (kind, bits) in self.pieces[enemy].iter_mut().enumerate() {
                if *bits & capture != 0 {
                    *bits ^= capture;
                    feature(enemy, kind, capture.trailing_zeros() as usize, false);
                    let removed = tt::piece(enemy, kind, capture.trailing_zeros() as usize);
                    self.key ^= removed;
                    if kind == P {
                        self.pawn_key ^= removed;
                    }
                    break;
                }
            }
        }
        self.pieces[c][m.kind] ^= from;
        let placed = if m.promote == 0 { m.kind } else { m.promote };
        self.pieces[c][placed] |= to;
        feature(c, m.kind, m.from, false);
        feature(c, placed, m.to, true);
        let left = tt::piece(c, m.kind, m.from);
        let arrived = tt::piece(c, placed, m.to);
        self.key ^= left ^ arrived;
        if m.kind == P {
            self.pawn_key ^= left;
            if placed == P {
                self.pawn_key ^= arrived;
            }
        }
        self.occ[c] ^= from | to;
        let distance = m.from.abs_diff(m.to);
        if m.kind == K && distance == 2 {
            let (a, b) = if m.to > m.from {
                (m.from + 3, m.from + 1)
            } else {
                (m.from - 4, m.from - 1)
            };
            let rook = (1 << a) | (1 << b);
            self.key ^= tt::piece(c, R, a) ^ tt::piece(c, R, b);
            self.occ[c] ^= rook;
            self.pieces[c][R] ^= rook;
            feature(c, R, a, false);
            feature(c, R, b, true);
        }
        self.rights &= !(revoke(m.from) | revoke(m.to));
        self.ep = if m.kind == P && distance == 16 {
            Some((m.from + m.to) / 2)
        } else {
            None
        };
        self.half = if takes || m.kind == P {
            0
        } else {
            self.half.saturating_add(1)
        };
        self.full = self.full.saturating_add(c as u32);
        self.side = enemy;
        self.key ^= tt::state(self.rights, self.ep);
        undo
    }
    pub fn unmake_move(&mut self, undo: Undo) {
        // Restore the previous incremental key together with the bitboards in O(1).
        *self = undo.0
    }
}
