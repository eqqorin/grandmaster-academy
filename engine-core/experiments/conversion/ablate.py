"""Prepare a disposable research build with all combinations of three evaluation terms."""
from pathlib import Path
import sys,shutil

src,dst=map(Path,sys.argv[1:])
shutil.copytree(src,dst,ignore=shutil.ignore_patterns('target','data'))
file=dst/'src/eval.rs'
text=file.read_text()
old='''            extra.mg += s * (threats + pressure + passed);
            extra.eg += s * (threats + passed);'''
new='''            static MASK: std::sync::LazyLock<u8> = std::sync::LazyLock::new(|| {
                std::env::var("CF_TERMS").ok().and_then(|s| s.parse().ok()).unwrap_or(7)
            });
            let flags = *MASK;
            let threats = if flags & 1 == 0 { 0 } else { threats };
            let pressure = if flags & 2 == 0 { 0 } else { pressure };
            let passed = if flags & 4 == 0 { 0 } else { passed };
            extra.mg += s * (threats + pressure + passed);
            extra.eg += s * (threats + passed);'''
if text.count(old)!=1:
    raise ValueError("Patch must be applied to build 367 first")
file.write_text(text.replace(old,new))
