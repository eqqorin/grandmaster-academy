use std::fmt::Write;
pub(crate) const P: usize = 0;
pub(crate) const N: usize = 1;
pub(crate) const B: usize = 2;
pub(crate) const R: usize = 3;
pub(crate) const Q: usize = 4;
pub(crate) const K: usize = 5;
const SYMBOLS: &[u8; 12] = b"PNBRQKpnbrqk";

// a1 = bit 0. White is 0, black is 1. Occupancy is cached per side.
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
            if (b.occ[0] | b.occ[1]) & (1 << i) != 0 || b.pieces[1 - side][P] & (1 << (i ^ 8)) == 0
            {
                return Err("Invalid en passant pawn");
            }
            b.ep = Some(i)
        }
        b.key = b.compute_key();
        Ok(b)
    }
    pub fn to_fen(&self) -> String {
        let mut out = String::new();
        for rank in (0..8).rev() {
            let mut gap = 0;
            for i in 8 * rank..8 * rank + 8 {
                if let Some(j) = self.pieces.iter().flatten().position(|m| m & (1 << i) != 0) {
                    if gap > 0 {
                        out.push((b'0' + gap) as char);
                        gap = 0
                    }
                    out.push(SYMBOLS[j] as char)
                } else {
                    gap += 1
                }
            }
            if gap > 0 {
                out.push((b'0' + gap) as char)
            }
            if rank != 0 {
                out.push('/')
            }
        }
        out.push_str(if self.side == 0 { " w " } else { " b " });
        if self.rights == 0 {
            out.push('-')
        }
        for (i, &x) in b"KQkq".iter().enumerate() {
            if self.rights & (1 << i) != 0 {
                out.push(x as char)
            }
        }
        write!(
            out,
            " {} {} {}",
            self.ep.map(square).unwrap_or_else(|| "-".into()),
            self.half,
            self.full
        )
        .unwrap();
        out
    }
}
