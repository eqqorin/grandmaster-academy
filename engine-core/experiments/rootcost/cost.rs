//! One quiet alternative per root, learned only from a completed iteration.
#[derive(Clone, Copy, Default)]
struct Effort {
    code: u16,
    nodes: u64,
}

#[derive(Default)]
pub(super) struct RootCost {
    top: [Effort; 2],
    hint: u16,
}

impl RootCost {
    pub(super) fn begin(&mut self) {
        self.top = [Effort::default(); 2];
    }

    pub(super) fn visit(&mut self, code: u16, nodes: u64) {
        if nodes > self.top[0].nodes {
            self.top[1] = self.top[0];
            self.top[0] = Effort { code, nodes };
        } else if nodes > self.top[1].nodes {
            self.top[1] = Effort { code, nodes };
        }
    }

    pub(super) fn commit(&mut self, winner: u16) {
        self.hint = self.top[usize::from(self.top[0].code == winner)].code;
    }

    pub(super) fn hint(&self) -> u16 {
        self.hint
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserve_runner_up_and_first_tie() {
        let mut r = RootCost::default();
        r.visit(42, 90);
        r.visit(50, 90);
        r.visit(99, 90);
        r.commit(42);
        assert_eq!(r.hint(), 50);
        r.commit(99);
        assert_eq!(r.hint(), 42);
    }

    #[test]
    fn failed_window_cannot_publish_or_leak_its_costs() {
        let mut r = RootCost::default();
        r.visit(11, 50);
        r.commit(31);
        r.begin();
        r.visit(22, 200);
        assert_eq!(r.hint(), 11);
        r.begin();
        r.visit(33, 75);
        r.visit(44, 65);
        r.commit(33);
        assert_eq!(r.hint(), 44);
        r.begin();
        r.visit(55, 8);
        r.commit(55);
        assert_eq!(r.hint(), 0);
    }
}
