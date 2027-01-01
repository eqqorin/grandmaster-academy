use std::{env, fs, path::PathBuf};

mod kpk_gen;
mod kppk_gen;
mod major_gen;
mod major_index;

fn main() {
    println!("cargo:rerun-if-changed=kpk_gen.rs");
    let output = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo build directory"));
    println!("cargo:rerun-if-changed=kppk_gen.rs");
    println!("cargo:rerun-if-changed=major_index.rs");
    println!("cargo:rerun-if-changed=major_gen.rs");
    for (name, queen) in [("krk.bin", false), ("kqk.bin", true)] {
        fs::write(output.join(name), major_gen::generate(queen))
            .expect("write lone-major distances");
    }
    let kpk = kpk_gen::solve();
    let kppk = kppk_gen::pack(&kppk_gen::solve(&kpk));
    fs::write(output.join("kpk.bin"), kpk).expect("write KPK distances");
    fs::write(output.join("kppk.bin"), kppk).expect("write KPPK distances");
    println!("cargo:rustc-check-cfg=cfg(gma_sidecar)");
    println!("cargo:rustc-check-cfg=cfg(gma_starter_net)");
    println!("cargo:rerun-if-env-changed=GMA_NNUE_FILE");
    println!("cargo:rerun-if-changed=weights/engine-id");
    let version = fs::read_to_string("weights/engine-id").expect("engine ID");
    let version = version.trim();
    assert!(version.starts_with("gma-engine-v") && (version.ends_with("-nnue") || version == "gma-engine-v1.1-smp-tb"));
    println!("cargo:rustc-env=GMA_ENGINE_ID={version}");
    let packaged = PathBuf::from("weights/gma-net-prod.nnue");
    let legacy = PathBuf::from("net/gma-net-v1.nnue");
    let source = match env::var_os("GMA_NNUE_FILE") {
        Some(s) if s == "none" => None,
        Some(s) => Some(PathBuf::from(s)),
        None => {
            println!("cargo:rerun-if-changed=weights");
            println!("cargo:rerun-if-changed=net");
            if packaged.exists() || version != "gma-engine-v1.1-smp-tb" {
                Some(packaged)
            } else {
                legacy.exists().then_some(legacy)
            }
        }
    };
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("embedded.nnue");
    if let Some(path) = source {
        println!("cargo:rerun-if-changed={}", path.display());
        let bytes = fs::read(&path).expect("Missing NNUE weights");
        assert!(bytes.len() == 402092 && bytes.starts_with(b"GMANET01"), "Bad NNUE file");
        // The small starter model helps order root moves. Only a new
        // candidate or promoted net replaces the classical leaf evaluator.
        println!("cargo:rerun-if-changed=net/gma-net-v1.nnue");
        if fs::read("net/gma-net-v1.nnue").is_ok_and(|v| v == bytes) {
            println!("cargo:rustc-cfg=gma_starter_net");
        }
        fs::write(out, bytes).unwrap();
    } else {
        // Keep the existing v1 source-only development build usable.
        fs::write(out, []).unwrap();
    }
}
