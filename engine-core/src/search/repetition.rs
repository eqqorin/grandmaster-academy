//! Count occurrences in the played game separately from a cycle
//! entirely within a hypothetical line.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Visit {
    Fresh,
    Second,
    Cutoff,
}

#[inline(always)]
fn history(keys: &[u64], key: u64) -> Visit {
    let Some(first) = keys.iter().position(|&k| k == key) else {
        return Visit::Fresh;
    };
    if keys[first + 1..].contains(&key) {
        Visit::Cutoff
    } else {
        Visit::Second
    }
}

#[inline(always)]
pub(super) fn twice(keys: &[u64], key: u64) -> bool {
    keys.len() >= 2 && history(keys, key) == Visit::Cutoff
}

#[inline(always)]
pub(super) fn visit(path: &[u64], ply: usize, null_floor: Option<usize>, key: u64) -> Visit {
    let visible = &path[null_floor.unwrap_or(0)..];
    // After a null move the visible segment is entirely hypothetical.
    // Otherwise the last 'ply' keys start at the search root.
    let (played, line) = visible.split_at(visible.len().saturating_sub(ply));
    if line.contains(&key) {
        Visit::Cutoff
    } else {
        history(played, key)
    }
}

#[cfg(test)]
mod tests {
    use super::{visit, Visit::*};

    #[test]
    fn distinct_game_and_line_boundaries() {
        let path = [8, 4, 8, 9, 1, 2, 3, 7];
        assert_eq!(visit(&path, 4, None, 4), Second);
        assert_eq!(visit(&path, 4, None, 8), Cutoff);
        assert_eq!(visit(&path, 4, None, 1), Cutoff);
        assert_eq!(visit(&path, 4, Some(5), 8), Fresh);
        assert_eq!(visit(&path, 4, Some(5), 1), Fresh);
        assert_eq!(visit(&path, 4, Some(5), 2), Cutoff);
        assert_eq!(visit(&path, 4, Some(8), 7), Fresh);
    }
}
