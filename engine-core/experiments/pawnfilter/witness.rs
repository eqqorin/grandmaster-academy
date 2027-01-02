const ALIGNMENT: [(u64, u64); 64] = {
    let mut table = [(0, 0); 64];
    let mut sq = 0;
    while sq < 64 {
        let lateral = RAYS[0][sq] | RAYS[1][sq];
        let diagonal = RAYS[4][sq] | RAYS[5][sq] | RAYS[6][sq] | RAYS[7][sq];
        let file = RAYS[2][sq] | RAYS[3][sq];
        table[sq] = (lateral | diagonal, lateral | diagonal | file);
        sq += 1;
    }
    table
};

impl Board {
    // Precondition: side to move is not in check. A plain push keeps a
    // king-file pin blocked. A non-king move from off every king ray
    // cannot expose a new attack. Castling and en passant never qualify.
    #[inline]
    pub(crate) fn proven_move(&self) -> bool {
        let us = &self.pieces[self.side];
        let occ = self.occ[0] | self.occ[1];
        let king = us[K].trailing_zeros() as usize;
        let (sideways, all) = ALIGNMENT[king];
        let clear = if self.side == 0 { !occ >> 8 } else { !occ << 8 };
        if clear & us[P] & !sideways != 0 {
            return true;
        }
        let targets = !(self.occ[self.side] | self.pieces[1 - self.side][K]);
        for (kind, &pieces) in us.iter().enumerate().take(Q + 1).skip(N) {
            let mut free = pieces & !all;
            while free != 0 {
                if attacks(kind, pop(&mut free), occ) & targets != 0 {
                    return true;
                }
            }
        }
        false
    }
}
