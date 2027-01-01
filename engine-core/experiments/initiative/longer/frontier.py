from pathlib import Path
p=Path('src/movegen.rs')
s=p.read_text().replace('    /// All attackers of a square', '''    // Direct rook or queen checks onto empty squares. The exchange
    // helper assumes a capture, so cancel the virtual pawn credit.
    pub(crate) fn heavy_checks(&self, mut emit: impl FnMut(Move)) {
        let occ = self.occ[0] | self.occ[1];
        let king = self.pieces[1 - self.side][K].trailing_zeros() as usize;
        for kind in [Q, R] {
            let mut sources = self.pieces[self.side][kind];
            if sources == 0 {
                continue;
            }
            let targets = attacks(kind, king, occ) & !occ;
            while sources != 0 {
                let from = pop(&mut sources);
                let mut checks = attacks(kind, from, occ) & targets;
                while checks != 0 {
                    let mv = Move {from, to: pop(&mut checks), kind, promote: 0};
                    if self.swap_score(mv, P) == crate::search::VALUE[P] {
                        emit(mv);
                    }
                }
            }
        }
    }

    /// All attackers of a square''')
p.write_text(s)
p=Path('src/search.rs')
s=p.read_text().replace('    pawn_ending: bool,','    pawn_ending: bool,\n    inside_q: bool,').replace('            pawn_ending: false,','            pawn_ending: false,\n            inside_q: false,')
s=s.replace('        self.order(b, ply, 0, !check);','''        self.order(b, ply, 0, !check);
        if !check && !self.inside_q {
            b.heavy_checks(|mv| self.frames[ply].moves.push(Candidate {
                mv, priority: 0, losing: false, quiet: true,
            }));
        }''').replace('            let child = self.negamax(b, 0, ply + 1, -beta, -alpha);','''            let prev = self.inside_q;
            self.inside_q = true;
            let child = self.negamax(b, 0, ply + 1, -beta, -alpha);
            self.inside_q = prev;''')
p.write_text(s)
