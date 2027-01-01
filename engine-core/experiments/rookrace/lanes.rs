// Candidate for a separate speed trial. Opposite rays share one subtraction.
// The first set bit on the high ray stops the borrow from the low ray.
// XOR includes both endpoints. Bit 0 also serves as a sentinel if there is
// no lower blocker. A missing high blocker borrows through bit 63.
#[inline(always)]
fn span(occ: u64, down: u64, up: u64) -> u64 {
    let left = (1u64 << 63) >> ((occ & down) | 1).leading_zeros();
    let right = occ & up;
    (right ^ right.wrapping_sub(left)) & (up | down)
}

#[inline(always)]
fn fast(i: usize, occ: u64, dirs: std::ops::Range<usize>) -> u64 {
    debug_assert!(matches!((dirs.start, dirs.end), (0, 4) | (4, 8) | (0, 8)));
    let mut result = 0;
    if dirs.start == 0 {
        result |= span(occ, RAYS[1][i], RAYS[0][i]) | span(occ, RAYS[3][i], RAYS[2][i]);
    }
    if dirs.end == 8 {
        result |= span(occ, RAYS[7][i], RAYS[4][i]) | span(occ, RAYS[6][i], RAYS[5][i]);
    }
    result
}
