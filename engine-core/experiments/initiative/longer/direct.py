from pathlib import Path
p=Path('src/movegen.rs')
s=p.read_text().replace("    pub(crate) fn possible(&self, mv: Move) -> bool {","""    pub(crate) fn safe_heavy_check(&self, b: &Board, mv: Move) -> bool {
        matches!(mv.kind, R | Q)
            && self.direct[mv.kind] & (1 << mv.to) != 0
            && b.swap_score(mv, P) == crate::search::VALUE[P]
    }
    #[inline]
    pub(crate) fn possible(&self, mv: Move) -> bool {""")
p.write_text(s)
p=Path('src/search.rs')
s=p.read_text().replace('        b.generate(captures_only, |mv| {','''        let checks = (!captures_only).then(|| crate::movegen::QuietChecks::new(b));
        b.generate(captures_only, |mv| {''').replace('            } else if frame.killers[0] == code {','''            } else if checks.as_ref().is_some_and(|c| c.safe_heavy_check(b, mv)) {
                350_000
            } else if frame.killers[0] == code {''')
p.write_text(s)
