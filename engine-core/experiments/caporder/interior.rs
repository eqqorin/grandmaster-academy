//! Smaller reductions for ordinary early replies on the principal line.
#[inline]
pub(super) fn adjusted(
    usual: u8,
    ply: usize,
    depth: u8,
    legal: usize,
    priority: i32,
    ordinary: bool,
) -> u8 {
    if ordinary
        && (1..=4).contains(&ply)
        && depth >= 5
        && (4..=12).contains(&legal)
        && priority >= 0
        && usual > 1
    {
        usual - 1
    } else {
        usual
    }
}

#[cfg(test)]
mod tests {
    use super::adjusted;

    #[test]
    fn only_shallow_principal_replies_get_one_extra_ply() {
        assert_eq!(adjusted(2, 1, 5, 4, 0, true), 1);
        assert_eq!(adjusted(4, 4, 8, 12, 500, true), 3);
        for args in [
            (0, 6, 6, 0, true),
            (5, 6, 6, 0, true),
            (2, 4, 6, 0, true),
            (2, 6, 3, 0, true),
            (2, 6, 13, 0, true),
            (2, 6, 6, -1, true),
            (2, 6, 6, 0, false),
        ] {
            let (ply, depth, number, priority, ordinary) = args;
            assert_eq!(adjusted(3, ply, depth, number, priority, ordinary), 3);
        }
    }

    #[test]
    fn keeps_existing_protections_and_at_least_one_reduction() {
        for reduction in 0..=64 {
            let next = adjusted(reduction, 2, 6, 6, 0, true);
            assert!(next <= reduction && reduction - next <= 1);
            assert_eq!(next == 0, reduction == 0);
        }
    }
}
