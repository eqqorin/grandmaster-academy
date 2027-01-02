//! Research executable only. Linked to the existing offline Fathom checker.
mod geometry;
use geometry::{distance, extract, line};
use std::io::{self, Write};

extern "C" {
    fn prepare_table() -> i32;
    fn raw_wdl(w: u64, b: u64, k: u64, r: u64, bishop: u64, n: u64, p: u64, side: u32) -> u32;
}

fn mix(mut n: u32) -> u32 {
    n ^= n >> 16;
    n = n.wrapping_mul(0x7feb352d);
    n ^= n >> 15;
    n.wrapping_mul(0x846ca68b) ^ (n >> 16)
}

fn main() -> io::Result<()> {
    // SAFETY: standalone single-threaded process, initialized once before any probes.
    assert_eq!(unsafe { prepare_table() }, 1);
    let mut file = io::BufWriter::new(io::stdout().lock());
    for p in 8i16..56 {
        if p & 7 >= 4 { continue; }
        for escort in 0i16..64 {
            if p == escort { continue; }
            for guard in 0i16..64 {
                if p == guard || distance(guard, escort) <= 1
                    || (guard >> 3 == (p >> 3) + 1 && ((guard & 7) - (p & 7)).abs() == 1) {
                    continue;
                }
                let id = ((p as u32) << 12) | ((escort as u32) << 6) | guard as u32;
                let fold = (mix(id) % 10) as u8;
                // An odd stride visits each square once. Try the first twelve.
                let offset = (mix(id ^ 74129) & 63) as i16;
                for step in 0..12 {
                    let rook = (offset + 27 * step) & 63;
                    if [escort, guard, p].contains(&rook) || line(rook, escort, p, guard) {
                        continue;
                    }
                    let wk = 1u64 << escort;
                    let bk = 1u64 << guard;
                    let pawns = 1u64 << p;
                    let rooks = 1u64 << rook;
                    for side in 0i16..2 {
                        // SAFETY: legal non-overlapping occupancy and a loaded four-man table.
                        let wdl = unsafe {
                            raw_wdl(wk | pawns, bk | rooks, wk | bk, rooks, 0, 0, pawns, side as u32)
                        };
                        assert!(matches!(wdl, 0 | 2 | 4));
                        let result = if side == 1 { wdl / 2 } else { 2 - wdl / 2 };
                        file.write_all(&[fold, result as u8, p as u8, escort as u8, guard as u8,
                                        rook as u8, side as u8])?;
                        let features = extract(p, escort, guard, rook, side);
                        file.write_all(&features.map(|x| x as i8 as u8))?;
                    }
                }
            }
        }
    }
    file.flush()
}
