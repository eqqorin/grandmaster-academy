use gma_engine::search::grid::choices;
use std::io::{self, BufReader, BufWriter, Read, Write};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut input = BufReader::new(io::stdin().lock());
    let mut out = BufWriter::new(io::stdout().lock());
    let mut row = [0_u8; 10];
    while input.read(&mut row[..1])? == 1 {
        input.read_exact(&mut row[1..])?;
        out.write_all(&choices(&row)?)?;
    }
    out.flush()?;
    Ok(())
}
