fn main() -> std::io::Result<()> {
    let args: Vec<_> = std::env::args().collect();
    let [_, arm, dest] = args.as_slice() else {
        return Err(std::io::Error::other("usage: sweep 1|2|3 shard.bin"));
    };
    let kind = arm.parse().map_err(|_| std::io::Error::other("bad arm"))?;
    gma_engine::queen::run(kind, dest)
}
