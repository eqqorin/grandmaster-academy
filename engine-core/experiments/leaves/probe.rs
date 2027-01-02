
#[cfg(not(target_arch = "wasm32"))]
#[doc(hidden)]
pub struct LeafProbe(Search<'static>);

#[cfg(not(target_arch = "wasm32"))]
impl Default for LeafProbe {
    fn default() -> Self {
        Self(Search::new(Vec::new(), f64::INFINITY, 100_000, None, Table::new()))
    }
}

#[cfg(not(target_arch = "wasm32"))]
impl LeafProbe {
    pub fn trace(&mut self, b: &mut Board) -> (Option<i32>, u64, String) {
        let s = &mut self.0;
        assert!(s.path.is_empty() && s.extensions == 0);
        s.nodes = 0;
        s.repetitions = 0;
        s.reserved = 0;
        // Offline depth-zero probes only. No root history or TT moves.
        s.pawn_ending = crate::kpk::evaluate(b).is_some();
        let score = s.negamax(b, 0, 0, -INF, INF);
        let mut line = String::new();
        if score.is_some() {
            for mv in &s.frames[0].pv {
                if !line.is_empty() {
                    line.push(' ');
                }
                line.push_str(&mv.uci());
                let _ = b.make_move(*mv);
            }
        }
        (score, s.nodes, line)
    }

    pub fn value(&mut self, b: &Board) -> i32 {
        self.0.evaluate(b)
    }
}
