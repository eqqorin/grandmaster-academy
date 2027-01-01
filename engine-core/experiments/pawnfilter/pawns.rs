// Reverse the pawn capture shifts to collect all candidate sources at once.
impl Board {
    #[inline(always)]
    fn tactical_pawns(&self) -> u64 {
        let enemy = 1 - self.side;
        let targets = (self.occ[enemy] & !self.pieces[enemy][K])
            | self.ep.map_or(0, |sq| 1u64 << sq);
        let empty = !(self.occ[0] | self.occ[1]);
        let (behind, promotions) = if self.side == 0 {
            (targets >> 8, (empty >> 8) & 0x00ff_0000_0000_0000)
        } else {
            (targets << 8, (empty << 8) & 0x0000_0000_0000_ff00)
        };
        let left = (behind & 0xfefe_fefe_fefe_fefe) >> 1;
        let right = (behind & 0x7f7f_7f7f_7f7f_7f7f) << 1;
        self.pieces[self.side][P] & (left | right | promotions)
    }
}
