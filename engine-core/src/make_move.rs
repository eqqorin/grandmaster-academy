use crate::board::*;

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
    pub fn uci(self) -> String {
        let mut s = square(self.from) + &square(self.to);
        if self.promote != 0 {
            s.push(b" nbrq"[self.promote] as char)
        }
        s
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
        let undo = Undo(*self);
        let c = self.side;
        let enemy = 1 - c;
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
            for p in &mut self.pieces[enemy] {
                *p &= !capture
            }
        }
        self.pieces[c][m.kind] ^= from;
        self.pieces[c][if m.promote == 0 { m.kind } else { m.promote }] |= to;
        self.occ[c] ^= from | to;
        let distance = m.from.abs_diff(m.to);
        if m.kind == K && distance == 2 {
            let rook = if m.to > m.from {
                (1 << (m.from + 3)) | (1 << (m.from + 1))
            } else {
                (1 << (m.from - 4)) | (1 << (m.from - 1))
            };
            self.occ[c] ^= rook;
            self.pieces[c][R] ^= rook;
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
        undo
    }
    pub fn unmake_move(&mut self, undo: Undo) {
        *self = undo.0
    }
}
