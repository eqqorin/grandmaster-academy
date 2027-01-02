#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rook_wins_require_correct_material_side_and_clock() -> Result<(), &'static str> {
        for fen in [
            "8/r7/8/8/8/5K2/2P5/3k4 w - - 0 3",
            "3K4/2p5/5k2/8/8/8/R7/8 b - - 0 3",
        ] {
            assert!(won_capture(&Board::from_fen(fen)?), "{fen}");
        }
        for fen in [
            "8/r7/8/8/8/5K2/2P5/3k4 b - - 0 3",
            "8/r7/8/2P5/8/5K2/8/3k4 w - - 0 3",
            "8/r7/8/8/8/5K2/2P5/3k4 w - - 1 3",
            "8/P7/8/2P5/5r2/8/6K1/3k4 b - - 0 1",
        ] {
            assert!(!won_capture(&Board::from_fen(fen)?), "{fen}");
        }
        Ok(())
    }
}
