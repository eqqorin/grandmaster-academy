// Offline equivalence test. The harness takes the original rays, step
// function and sliding attack routine directly from the parent engine.
#[cfg(test)]
mod tests {
    use super::*;

    fn slow(sq: usize, occupied: u64, from: usize, to: usize) -> u64 {
        let mut result = 0;
        for &delta in &DIR[from..to] {
            let mut start = sq;
            while let Some(next) = step(start, delta) {
                let bit = 1u64 << next;
                result |= bit;
                if occupied & bit != 0 {
                    break;
                }
                start = next;
            }
        }
        result
    }

    #[test]
    fn all_blocker_combinations() {
        let mut counts = [0usize; 2];
        for sq in 0..64 {
            for (k, (start, end)) in [(0, 4), (4, 8)].into_iter().enumerate() {
                let mask = slow(sq, 0, start, end);
                let mut occ = 0u64;
                loop {
                    let expected = slow(sq, occ, start, end);
                    for board in [occ, occ | !mask] {
                        assert_eq!(slides(sq, board, start..end), expected);
                        assert_eq!(fast(sq, board, start..end), expected, "{sq} {board:016x}");
                        assert_eq!(fast(sq, board, 0..8), slow(sq, board, 0, 8));
                    }
                    counts[k] += 1;
                    occ = occ.wrapping_sub(mask) & mask;
                    if occ == 0 {
                        break;
                    }
                }
            }
        }
        println!("rook {} bishop {}", counts[0], counts[1]);
        assert_eq!(counts[0], 64 * (1usize << 14));
    }
}
