//! Generate independent checking knight forks or rook skewers. White
//! must be able to take the target safely after EVERY legal response.
//! Build with rustc -O. Six bytes per accepted case, in canonical order.
use std::fs::OpenOptions;
use std::io::{self, BufWriter, Write};

type Mask = u64;
fn bit(square: usize) -> Mask {
    1 << square
}
fn pop(bits: &mut Mask) -> usize {
    let sq = bits.trailing_zeros() as usize;
    *bits &= *bits - 1;
    sq
}

fn offsets(square: usize, tests: impl Fn(i32, i32) -> bool) -> Mask {
    let mut mask = 0;
    for to in 0..64 {
        let dx = (to % 8) as i32 - (square % 8) as i32;
        let dy = (to / 8) as i32 - (square / 8) as i32;
        if tests(dx, dy) {
            mask |= bit(to);
        }
    }
    mask
}

// A zero line may be direct, so distinguish non-collinear targets.
fn between(from: usize, to: usize, queen: bool) -> Option<Mask> {
    let dx = (to % 8) as i32 - (from % 8) as i32;
    let dy = (to / 8) as i32 - (from / 8) as i32;
    if dx != 0 && dy != 0 && (!queen || dx.abs() != dy.abs()) {
        return None;
    }
    let step = dx.signum() + 8 * dy.signum();
    let mut mask = 0;
    for i in 1..dx.abs().max(dy.abs()) {
        mask |= bit((from as i32 + i * step) as usize);
    }
    Some(mask)
}

struct Attacks {
    king: [Mask; 64],
    knight: [Mask; 64],
    pawn: [Mask; 64],
}

impl Attacks {
    fn new() -> Self {
        let king = std::array::from_fn(|i| offsets(i, |x, y| x.abs().max(y.abs()) == 1));
        let knight = std::array::from_fn(|i| offsets(i, |x, y| x.abs() * y.abs() == 2));
        let pawn = std::array::from_fn(|i| offsets(i, |x, y| x.abs() == 1 && y == 1));
        Self { king, knight, pawn }
    }

    // The king is between rook and queen. Require at least two squares
    // from the destination to the king and three from the king to the queen.
    // No king reply can take the rook or protect the queen in one step.
    fn skewers(&self, sink: &mut impl Write) -> io::Result<()> {
        let mut examined = 0u64;
        let mut accepted = 0u64;
        let mut replies = 0u64;
        let mut histogram = [0u64; 9];
        for bk in (0usize..64).filter(|s| s % 8 < 4) {
            for queen in 0usize..64 {
                let Some(behind) = between(bk, queen, false) else {
                    continue;
                };
                if behind.count_ones() < 2 {
                    continue;
                }
                let horizontal = bk / 8 == queen / 8;
                let line = if horizontal {
                    255 << (bk & 56)
                } else {
                    0x0101010101010101u64 << (bk & 7)
                };
                for rook in 0usize..64 {
                    // No existing direct attack on either target.
                    if between(rook, bk, false).is_some() || between(rook, queen, false).is_some() {
                        continue;
                    }
                    let dest = if horizontal {
                        (bk & 56) | (rook & 7)
                    } else {
                        (rook & 56) | (bk & 7)
                    };
                    let ray = between(dest, queen, false).unwrap();
                    if ray & bit(bk) == 0 || self.king[bk] & bit(dest) != 0 {
                        continue;
                    }
                    let blocked = ray
                        | between(rook, dest, false).unwrap()
                        | bit(dest)
                        | bit(rook)
                        | bit(queen);
                    for wk in 0..64 {
                        // Use only unambiguous cases without a possible pin
                        // of the checking rook to its own king by the queen.
                        if blocked & bit(wk) != 0
                            || self.king[wk] & bit(bk) != 0
                            || between(queen, wk, true).is_some()
                        {
                            continue;
                        }
                        let escape = self.king[bk] & !(line | self.king[wk] | bit(wk));
                        for pawn in 8..56 {
                            if (blocked | bit(wk)) & bit(pawn) != 0
                                || self.pawn[pawn] & (bit(queen) | bit(bk)) != 0
                            {
                                continue;
                            }
                            examined += 1;
                            let count = (escape & !self.pawn[pawn]).count_ones();
                            if count == 0 {
                                continue;
                            }
                            sink.write_all(&[
                                bk as u8,
                                queen as u8,
                                rook as u8,
                                wk as u8,
                                pawn as u8,
                                128 + dest as u8,
                            ])?;
                            accepted += 1;
                            replies += u64::from(count);
                            histogram[count as usize] += 1;
                        }
                    }
                }
            }
        }
        eprintln!(
            "skewer examined {} unique {} replies {} histogram {:?}",
            examined, accepted, replies, histogram
        );
        Ok(())
    }

    fn enumerate(&self, queen: bool, sink: &mut impl Write) -> io::Result<()> {
        let mut accepted = 0u64;
        let mut examined = 0u64;
        let mut replies = 0u64;
        let mut reply_hist = [0u64; 9];
        // Fix the defending king on files a-d to remove file reflections.
        // Pawn direction and White to move already fix the other axis.
        for bk in (0..64).filter(|s| s % 8 < 4) {
            for major in 0..64 {
                if major == bk {
                    continue;
                }
                let fork = self.knight[bk] & self.knight[major];
                if fork == 0 {
                    continue;
                }
                let targets = bit(bk) | bit(major);
                for n in 0..64 {
                    if (bit(n) | self.knight[n]) & targets != 0 {
                        continue;
                    }
                    let jumps = self.knight[n] & fork;
                    if jumps == 0 {
                        continue;
                    }
                    for wk in 0..64 {
                        if (bit(wk) | self.king[wk]) & targets != 0 || wk == n {
                            continue;
                        }
                        let ray = between(major, wk, queen);
                        let occupied = targets | bit(wk) | bit(n);
                        for pawn in 8..56 {
                            if occupied & bit(pawn) != 0 || self.pawn[pawn] & targets != 0 {
                                continue;
                            }
                            let stationary = bit(bk) | bit(pawn);
                            if ray.is_some_and(|x| x & (stationary | bit(n)) == 0) {
                                continue;
                            }
                            let mut options = jumps & !(bit(wk) | bit(pawn));
                            if options == 0 {
                                continue;
                            }
                            examined += 1;
                            let mut solution = None;
                            while options != 0 {
                                let dest = pop(&mut options);
                                // The knight may be shielding its king.
                                if ray.is_some_and(|x| x & (stationary | bit(dest)) == 0) {
                                    continue;
                                }
                                // A knight check cannot be blocked. A forked slider
                                // is a knight jump away, so only king moves can reply.
                                let escape = self.king[bk]
                                    & !(self.king[wk]
                                        | self.knight[dest]
                                        | self.pawn[pawn]
                                        | bit(major)
                                        | bit(wk));
                                // Reject mate and every line allowing KxN after NxR/Q.
                                // The target square has no white king or pawn guard.
                                if escape == 0 || escape & self.king[major] != 0 {
                                    continue;
                                }
                                if solution.is_some() {
                                    solution = None;
                                    break;
                                }
                                solution = Some((dest, escape.count_ones()));
                            }
                            if let Some((dest, count)) = solution {
                                sink.write_all(&[
                                    bk as u8,
                                    major as u8,
                                    n as u8,
                                    wk as u8,
                                    pawn as u8,
                                    dest as u8 + 64 * u8::from(queen),
                                ])?;
                                reply_hist[count as usize] += 1;
                                accepted += 1;
                                replies += u64::from(count);
                            }
                        }
                    }
                }
            }
        }
        let kind = if queen { "queen" } else { "rook" };
        eprintln!(
            "{} examined {} unique {} replies {} histogram {:?}",
            kind, examined, accepted, replies, reply_hist
        );
        Ok(())
    }
}
fn main() -> io::Result<()> {
    let path = std::env::args_os()
        .nth(1)
        .expect("path for new binary exercise stream");
    let file = OpenOptions::new().write(true).create_new(true).open(path)?;
    let mut writer = BufWriter::new(file);
    let attacks = Attacks::new();
    if std::env::args_os().nth(2).as_deref() == Some(std::ffi::OsStr::new("--skewers")) {
        attacks.skewers(&mut writer)?;
    } else {
        attacks.enumerate(false, &mut writer)?;
        attacks.enumerate(true, &mut writer)?;
    }
    writer.flush()
}
