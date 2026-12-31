//! Orthodox chess position. All state needed for make/unmake is inline.
use std::fmt::{self, Write};

pub(crate) const P: usize = 0;
pub(crate) const N: usize = 1;
pub(crate) const B: usize = 2;
pub(crate) const R: usize = 3;
pub(crate) const Q: usize = 4;
pub(crate) const K: usize = 5;
const SYMBOLS: &[u8; 12] = b"PNBRQKpnbrqk";

/// a1 = bit 0. White is 0, black is 1. Within each side the masks
/// follow PNBRQK order. Bits 0..3 of rights correspond to KQkq.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Board {
    pub(crate) pieces: [[u64; 6]; 2],
    pub(crate) occ: [u64; 2],
    pub(crate) side: usize,
    pub(crate) rights: u8,
    pub(crate) ep: Option<usize>,
    pub(crate) half: u32,
    pub(crate) full: u32,
    pub(crate) key: u64,
    pub(crate) pawn_key: u64,
}
pub(crate) fn square(i: usize) -> String {
    format!("{}{}", (b'a' + (i % 8) as u8) as char, 1 + i / 8)
}
impl Board {
    #[inline(always)]
    pub const fn occupied(&self) -> u64 {
        self.occ[0] | self.occ[1]
    }

    pub const fn halfmove_clock(&self) -> u32 {
        self.half
    }

    /// Accept four position fields (default clocks 0 and 1) or a full FEN.
    /// Checks structural invariants, not whether the entire game is reachable.
    pub fn from_fen(fen: &str) -> Result<Self, &'static str> {
        let mut f = fen.split_ascii_whitespace();
        let layout = f.next().ok_or("Missing board")?;
        let side = match f.next() {
            Some("w") => 0,
            Some("b") => 1,
            _ => return Err("Invalid turn"),
        };
        let rights = f.next().ok_or("Missing castling rights")?;
        let ep = f.next().ok_or("Missing en passant")?;
        let (half, full) = match (f.next(), f.next(), f.next()) {
            (None, None, None) => (0, 1),
            (Some(h), Some(m), None) if h.bytes().chain(m.bytes()).all(|x| x.is_ascii_digit()) => (
                h.parse().map_err(|_| "Invalid halfmove")?,
                m.parse().map_err(|_| "Invalid fullmove")?,
            ),
            _ => return Err("Expected four or six FEN fields"),
        };
        if full == 0 {
            return Err("Invalid fullmove");
        }
        let mut b = Self {
            pieces: [[0; 6]; 2],
            occ: [0; 2],
            side,
            rights: 0,
            ep: None,
            half,
            full,
            key: 0,
            pawn_key: 0,
        };
        let mut rows = layout.split('/');
        for rank in (0..8).rev() {
            let mut file = 0;
            let mut gap = false;
            for c in rows.next().ok_or("Missing rank")?.bytes() {
                if file >= 8 {
                    return Err("Rank overflow");
                }
                if (b'1'..=b'8').contains(&c) {
                    if gap {
                        return Err("Repeated empty count");
                    }
                    file += (c - b'0') as usize;
                    gap = true;
                    continue;
                }
                gap = false;
                let i = SYMBOLS
                    .iter()
                    .position(|&x| x == c)
                    .ok_or("Invalid piece")?;
                let bit = 1u64 << (8 * rank + file);
                b.pieces[i / 6][i % 6] |= bit;
                if i % 6 == P {
                    b.pawn_key ^= crate::tt::piece(i / 6, P, 8 * rank + file);
                }
                b.occ[i / 6] |= bit;
                file += 1;
            }
            if file != 8 {
                return Err("Invalid rank width");
            }
        }
        if rows.next().is_some() {
            return Err("Extra rank");
        }
        for c in 0..2 {
            let p = b.pieces[c];
            if p[K].count_ones() != 1
                || p[P] & 0xff000000000000ff != 0
                || p[P].count_ones() > 8
                || b.occ[c].count_ones() > 16
            {
                return Err("Invalid piece placement");
            }
        }
        if rights != "-" {
            for x in rights.bytes() {
                let bit = 1
                    << b"KQkq"
                        .iter()
                        .position(|&v| v == x)
                        .ok_or("Invalid castling right")?;
                if b.rights & bit != 0 {
                    return Err("Duplicate castling right");
                }
                b.rights |= bit;
            }
        }
        if ep != "-" {
            let s = ep.as_bytes();
            if s.len() != 2 || !(b'a'..=b'h').contains(&s[0]) || s[1] != b"63"[side] {
                return Err("Invalid en passant square");
            }
            let i = ((s[1] - b'1') * 8 + s[0] - b'a') as usize;
            // A double push vacates its origin and crosses an empty target.
            // FEN still records that target when no enemy pawn can capture.
            let pawn = i ^ 8;
            let origin = if side == 0 { i + 8 } else { i - 8 };
            if b.occupied() & ((1 << i) | (1 << origin)) != 0
                || b.pieces[1 - side][P] & (1 << pawn) == 0
            {
                return Err("Invalid en passant pawn");
            }
            b.ep = Some(i)
        }
        b.key = b.compute_key();
        Ok(b)
    }
    pub fn to_fen(&self) -> String {
        self.to_string()
    }
}

impl fmt::Display for Board {
    fn fmt(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result {
        for rank in (0..8).rev() {
            let mut gap = 0;
            for i in 8 * rank..8 * rank + 8 {
                if let Some(j) = self.pieces.iter().flatten().position(|m| m & (1 << i) != 0) {
                    if gap > 0 {
                        out.write_char((b'0' + gap) as char)?;
                        gap = 0
                    }
                    out.write_char(SYMBOLS[j] as char)?
                } else {
                    gap += 1
                }
            }
            if gap > 0 {
                out.write_char((b'0' + gap) as char)?
            }
            if rank != 0 {
                out.write_char('/')?
            }
        }
        out.write_str(if self.side == 0 { " w " } else { " b " })?;
        if self.rights == 0 {
            out.write_char('-')?
        }
        for (i, &x) in b"KQkq".iter().enumerate() {
            if self.rights & (1 << i) != 0 {
                out.write_char(x as char)?
            }
        }
        if let Some(i) = self.ep {
            write!(out, " {}{}", (b'a' + (i % 8) as u8) as char, 1 + i / 8)?;
        } else {
            out.write_str(" -")?;
        }
        write!(out, " {} {}", self.half, self.full)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

    #[test]
    fn starting_piece_masks_and_occupancies() -> Result<(), &'static str> {
        let b = Board::from_fen(START)?;
        let white = [0xff00, 0x42, 0x24, 0x81, 0x08, 0x10];
        assert_eq!(b.pieces, [white, white.map(u64::swap_bytes)]);
        assert_eq!(b.occ, [0xffff, 0xffff << 48]);
        assert_eq!(
            (b.side, b.rights, b.ep, b.half, b.full),
            (0, 15, None, 0, 1)
        );
        assert_eq!(b.to_fen(), START);
        Ok(())
    }

    #[test]
    fn fen_tracks_turn_castling_ep_and_clocks() -> Result<(), &'static str> {
        let fen = "r3k2r/8/8/8/3pP3/8/8/R3K2R b Kq e3 0 37";
        let b = Board::from_fen(fen)?;
        assert_eq!(
            (b.side, b.rights, b.ep, b.half, b.full),
            (1, 9, Some(20), 0, 37)
        );
        assert_eq!(b.to_fen(), fen);
        let layout = "r3k2r/8/8/8/3pP3/8/8/R3K2R";
        let parse = |state: &str| Board::from_fen(&format!("{layout} {state}"));
        let short = parse("b Kq e3")?;
        assert_eq!((short.half, short.full), (0, 1));
        assert_eq!(short.key, b.key);
        let no_ep = parse("b Kq -")?;
        assert_ne!(b.key, no_ep.key);
        assert_ne!(no_ep.key, parse("w Kq -")?.key);
        assert_ne!(no_ep.key, parse("b Qk -")?.key);
        assert_eq!(no_ep.pawn_key, b.pawn_key);
        Ok(())
    }

    #[test]
    fn reject_malformed_fen_and_impossible_double_push() {
        for fen in [
            "4k3/8/8/8/8/8/8/4K3 w KK -",
            "4k3/8/8/8/8/8/8/4K3 w - - 0 0",
            "4k3/8/8/8/8/8/8/4K3 b - - 0",
            "4k3/8/8/8/8/8/8/4K3 x - -",
            "4k3/8/8/8/8/8/8/4K4 w - -",
            "4k3/8/8/8/8/8/8/P3K3 w - -",
            "4k3/8/8/8/8/8/8/4KK2 w - -",
            "4k3/8/8/3pP3/8/8/8/4K3 w - d3",
            "4k3/8/8/4P3/8/8/8/4K3 w - d6",
            "4k3/8/3n4/3pP3/8/8/8/4K3 w - d6",
            "4k3/3n4/8/3pP3/8/8/8/4K3 w - d6",
            "4k3/8/8/8/3pP3/8/4B3/4K3 b - e3",
        ] {
            assert!(Board::from_fen(fen).is_err(), "{fen}");
        }
    }
}
