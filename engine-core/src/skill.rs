pub(crate) fn depth_cap(elo: u16) -> u8 {
    1 + ((elo - 800) / 200) as u8
}
