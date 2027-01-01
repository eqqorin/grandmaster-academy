// Native worker state. Only one continuation survives to the very next request.
#[derive(Default)]
struct Driver {
    engine: UciSession,
    next: Option<(String, String)>,
}

impl Driver {
    fn remember(&mut self, pos: &Position, pv: &[String], depth: u8, nodes: u64) {
        self.next = None;
        if depth >= 3 && nodes > 0 {
            if let [choice, reply, follow, ..] = pv {
                let sep = if pos.route.ends_with('|') { "" } else { " " };
                self.next = Some((
                    format!("{}{sep}{choice} {reply}", pos.route),
                    follow.clone(),
                ));
            }
        }
    }

    fn finish_line(
        &mut self,
        pos: &Position,
        result: &mut gma_engine::search::SearchResult,
        cancelled: bool,
    ) -> bool {
        let prior = self.next.take();
        if cancelled {
            return false;
        }
        if result.depth > 0 || result.nodes > 0 {
            if result.best_move.as_ref() == result.pv.first() {
                self.remember(pos, &result.pv, result.depth, result.nodes);
            }
            return false;
        }
        if result.best_move.is_none() || result.pv.len() != 1 {
            return false;
        }
        let Some((route, mv)) = prior else {
            return false;
        };
        if route != pos.route {
            return false;
        }
        let Ok(mut board) = Board::from_fen(&pos.fen) else {
            return false;
        };
        // Recheck legality on the current board. Never carry a score or depth over.
        let mut legal = false;
        board.legal_moves(|m| legal |= m.uci() == mv);
        if !legal {
            return false;
        }
        result.pv[0].clone_from(&mv);
        result.best_move = Some(mv);
        true
    }
}
