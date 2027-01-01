// One 64-bit sum holds all four hidden units. Each signed coefficient
// is sign extended before adding at its place value. The positive bias
// in each lane prevents carry or borrow between adjacent partial sums.
const fn pack(row: [i32; 4]) -> u64 {
    let mut z = 0u64;
    let mut j = 0;
    while j < 4 {
        z = z.wrapping_add((row[j] as u64) << (16 * j));
        j += 1;
    }
    z
}

const TERMS: [u64; WIDTH] = {
    let mut coefficients = [0; WIDTH];
    let mut i = 0;
    while i < WIDTH {
        coefficients[i] = pack(WEIGHTS[i]);
        i += 1;
    }
    coefficients
};

const _: () = {
    let mut j = 0;
    while j < 4 {
        let mut worst = BIAS[j].abs();
        let mut i = 0;
        while i < WIDTH {
            worst += BOUNDS[i] * WEIGHTS[i][j].abs();
            i += 1;
        }
        assert!(worst < 32768);
        assert!(OUT[j].abs() < 100000);
        j += 1;
    }
};

#[inline(always)]
fn perspective(x: [i16; 24]) -> i32 {
    let mut total = 0x8000_8000_8000_8000u64.wrapping_add(pack(BIAS));
    for i in 0..WIDTH {
        let n = x[INDEX[i]];
        debug_assert!((0..=BOUNDS[i]).contains(&i32::from(n)));
        total = total.wrapping_add((n as u64).wrapping_mul(TERMS[i]));
    }
    let mut value = 0;
    for (j, w) in OUT.iter().enumerate() {
        let lane = ((total >> (16 * j)) & 65535) as i32 - 32768;
        value += lane.clamp(0, 1024) * w;
    }
    value
}

#[inline(always)]
pub(super) fn score(features: [[i16; 24]; 2]) -> i32 {
    ((perspective(features[0]) - perspective(features[1])) / 4096).clamp(-80, 80)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signed_sums_at_both_extremes_and_interior() {
        let mut state = 211187u32;
        for case in 0..10000 {
            let mut input = [0i16; 24];
            let mut sum = BIAS;
            for i in 0..WIDTH {
                state = state.wrapping_mul(1664525).wrapping_add(1013904223);
                let n = match case {
                    0 => 0,
                    1 => BOUNDS[i],
                    2..=5 => i32::from(WEIGHTS[i][case - 2] < 0) * BOUNDS[i],
                    6..=9 => i32::from(WEIGHTS[i][case - 6] > 0) * BOUNDS[i],
                    _ => (state % (BOUNDS[i] as u32 + 1)) as i32,
                };
                input[INDEX[i]] = n as i16;
                for (v, w) in sum.iter_mut().zip(WEIGHTS[i]) {
                    *v += n * w;
                }
            }
            let scalar = sum.iter().zip(OUT).map(|(&v,w)|v.clamp(0,1024)*w).sum::<i32>();
            assert_eq!(scalar, perspective(input));
            assert_eq!(score([input, input]), 0);
            assert_eq!(score([input, [0; 24]]), -score([[0; 24], input]));
        }
    }
}
