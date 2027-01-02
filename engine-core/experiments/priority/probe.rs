//! Serialize every legal quiet move and integer bonus as two little-endian values.
use gma_engine::{export_prior, Board};
use std::io::{self, BufRead, BufWriter, Write};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut out = BufWriter::new(io::stdout().lock());
    for text in io::stdin().lock().lines() {
        let mut board = Board::from_fen(&text?)?;
        let result = export_prior(&mut board);
        out.write_all(&u16::try_from(result.len())?.to_le_bytes())?;
        for (code, prior) in result {
            out.write_all(&u16::try_from(code)?.to_le_bytes())?;
            out.write_all(&i16::try_from(prior)?.to_le_bytes())?;
        }
    }
    out.flush()?;
    Ok(())
}
