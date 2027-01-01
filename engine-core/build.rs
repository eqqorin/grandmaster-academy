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
    println!("cargo:rustc-check-cfg=cfg(gma_residual)");
    println!("cargo:rustc-check-cfg=cfg(gma_dual)");
    println!("cargo:rerun-if-env-changed=GMA_RESIDUAL_FILE");
    let correction = env::var_os("GMA_RESIDUAL_FILE")
        .filter(|_| env::var_os("CARGO_FEATURE_RESIDUAL_EVAL").is_some());
    let version = fs::read_to_string("weights/engine-id").expect("engine ID");
    let version = version.trim();
    assert!(
        version.starts_with("gma-engine-v")
            && (version.ends_with("-nnue") || version == "gma-engine-v1.1-smp-tb")
    );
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
        assert!(
            bytes.len() == 402092 && bytes.starts_with(b"GMANET01"),
            "Bad NNUE file"
        );
        // The small starter model helps order root moves. Only a new
        // candidate or promoted net replaces the classical leaf evaluator.
        println!("cargo:rerun-if-changed=net/gma-net-v1.nnue");
        if fs::read("net/gma-net-v1.nnue").is_ok_and(|v| v == bytes) {
            println!("cargo:rustc-cfg=gma_starter_net");
            if let Some(file) = correction {
                assert!(
                    env::var_os("CARGO_FEATURE_HYBRID_EVAL").is_none(),
                    "Choose one leaf evaluator"
                );
                let file = PathBuf::from(file);
                println!("cargo:rerun-if-changed={}", file.display());
                let data = fs::read(file).expect("Missing residual network");
                validate_correction(&data);
                if data.starts_with(b"GMADEL02") {
                    println!("cargo:rustc-cfg=gma_dual");
                }
                fs::write(output.join("residual.bin"), data).unwrap();
                println!("cargo:rustc-cfg=gma_residual");
            }
        } else {
            assert!(
                correction.is_none(),
                "Corrections apply to the starter only"
            );
        }
        fs::write(out, bytes).unwrap();
    } else {
        // Keep the existing v1 source-only development build usable.
        assert!(correction.is_none(), "Corrections require the starter");
        fs::write(out, []).unwrap();
    }
}

// At most 32 pieces plus the bias. Piece removal precedes replacement.
// The largest dot product plus bias also fits in a signed i32.
fn validate_correction(data: &[u8]) {
    const FEATURES: usize = 769 * 32;
    // The second format adds 32 output weights, with identical feature
    // arithmetic. Even two 32-term dot products fit comfortably in i32.
    let head = if data.starts_with(b"GMADEL01") {
        32
    } else if data.starts_with(b"GMADEL02") {
        64
    } else {
        panic!("Invalid correction format");
    };
    assert_eq!(
        data.len(),
        8 + (FEATURES + head) * 2 + 4,
        "Invalid correction size"
    );
    let end = data.len() - 4;
    for (i, raw) in data[8..end].as_chunks::<2>().0.iter().enumerate() {
        let limit = if i < FEATURES { 992 } else { 1024 };
        assert!(
            i16::from_le_bytes(*raw).unsigned_abs() <= limit,
            "Unsafe correction coefficient"
        );
    }
    assert!(
        i32::from_le_bytes(data[end..].try_into().unwrap()).unsigned_abs() <= 1_000_000,
        "Unsafe correction bias"
    );
}
