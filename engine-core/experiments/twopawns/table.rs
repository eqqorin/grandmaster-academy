//! Compile next to copies of the two build-time solvers from the website.
mod kpk_gen;
mod kppk_gen;
fn main() -> std::io::Result<()> {
    let single = kpk_gen::solve();
    std::fs::write("kpk.bin", &single)?;
    let raw = kppk_gen::solve(&single);
    std::fs::write("kppk.bin", kppk_gen::pack(&raw))?;
    std::fs::write("kppk.raw", raw)
}
