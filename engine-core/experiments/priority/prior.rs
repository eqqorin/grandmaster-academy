// Quantized move prior. It has no access to scores, player data or the search clock.
#[cfg(any(test, feature = "escape-order"))]
include!("prior_weights.rs");

#[cfg(any(test, feature = "escape-order"))]
impl Escapes {
    #[inline(always)]
    pub(crate) fn prior(&self, b: &Board, mv: Move) -> i32 {
        let flip = 56 * b.side;
        let a = mv.from ^ flip;
        let z = mv.to ^ flip;
        let src = 1u64 << mv.from;
        let dst = 1u64 << mv.to;
        let p = mv.kind;
        let k = b.pieces[1 - b.side][K].trailing_zeros() as usize;
        if k >= 64 {
            return 0;
        }
        let dist = (mv.to / 8).abs_diff(k / 8).max((mv.to % 8).abs_diff(k % 8));
        let bits = usize::from(self.foe & src != 0)
            | (usize::from(self.foe & dst != 0) << 1)
            | (usize::from(self.foe_pawns & src != 0) << 2)
            | (usize::from(self.foe_pawns & dst != 0) << 3)
            | (usize::from(self.friendly & src != 0) << 4)
            | (usize::from(self.our_pawns & dst != 0) << 5);
        let castle = usize::from(p == K && a.abs_diff(z) == 2);
        let sum = i32::from(HINT[p])
            + i32::from(HINT[6 + 64 * p + a])
            + i32::from(HINT[390 + 64 * p + z])
            + i32::from(HINT[774 + 15 * p + 7 + z / 8 - a / 8])
            + i32::from(HINT[864 + 8 * p + dist])
            + i32::from(HINT[912 + 64 * p + bits])
            + i32::from(HINT[1296 + castle]);
        sum.clamp(-576, 576)
    }
}
