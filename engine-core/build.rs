use std::{env, fs, path::PathBuf};

fn main() {
    println!("cargo:rustc-check-cfg=cfg(gma_sidecar)");
    println!("cargo:rerun-if-env-changed=GMA_NNUE_FILE");
    let default = PathBuf::from("net/gma-net-v1.nnue");
    let source = match env::var_os("GMA_NNUE_FILE") {
        Some(s) if s == "none" => None,
        Some(s) => Some(PathBuf::from(s)),
        None => {
            println!("cargo:rerun-if-changed=net");
            default.exists().then_some(default)
        }
    };
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("embedded.nnue");
    if let Some(path) = source {
        println!("cargo:rerun-if-changed={}", path.display());
        fs::copy(path, out).expect("Cannot read GMA_NNUE_FILE");
    } else {
        fs::write(out, []).unwrap();
    }
}
