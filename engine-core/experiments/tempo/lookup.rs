//! Compare both attack kernels within the same process. See README for setup.
use std::{hint::black_box, time::Instant};

mod board {
    pub const N: usize = 1;
    pub const B: usize = 2;
    pub const R: usize = 3;
    pub const Q: usize = 4;
}

#[allow(dead_code)]
#[path = "after.rs"]
mod after;
#[allow(dead_code)]
#[path = "before.rs"]
mod before;

const SAMPLES: usize = 101;
const CALLS: u32 = 65536;
#[inline(never)]
fn run<const OLD: bool, const PIECE: usize>(seed: u64) -> (u128, u64) {
    let start = Instant::now();
    let mut value = 0;
    let mut state = black_box(seed);
    for i in 0..CALLS {
        state = state.wrapping_mul(6364136223846793005).wrapping_add(1);
        let sq = (state >> 58) as usize;
        let occ = if i & 1 == 0 {
            state
        } else {
            state & state.rotate_right(17)
        };
        let mask = if OLD {
            before::attacks(PIECE, sq, occ)
        } else {
            after::attacks(PIECE, sq, occ)
        };
        value ^= black_box(mask);
    }
    (start.elapsed().as_nanos(), value)
}

fn compare<const PIECE: usize>() {
    let mut times = [[0; SAMPLES]; 2];
    let mut ratios = [0.0; SAMPLES];
    for (i, ratio) in ratios.iter_mut().enumerate() {
        let seed = i as u64 + 317;
        let [a, b] = if i % 2 == 0 {
            [run::<true, PIECE>(seed), run::<false, PIECE>(seed)]
        } else {
            let new = run::<false, PIECE>(seed);
            [run::<true, PIECE>(seed), new]
        };
        assert_eq!(a.1, b.1);
        times[0][i] = a.0;
        times[1][i] = b.0;
        *ratio = a.0 as f64 / b.0 as f64;
    }
    ratios.sort_unstable_by(f64::total_cmp);
    let [old, new] = times.map(|mut x| {
        x.sort_unstable();
        x[SAMPLES / 2] as f64 / f64::from(CALLS)
    });
    println!("{PIECE},{old:.3},{new:.3},{:.3}", ratios[SAMPLES / 2]);
}

fn main() {
    println!("piece,prior_ns_per_lookup,new_ns_per_lookup,median_paired_speed_ratio");
    compare::<{ board::B }>();
    compare::<{ board::R }>();
    compare::<{ board::Q }>();
}
