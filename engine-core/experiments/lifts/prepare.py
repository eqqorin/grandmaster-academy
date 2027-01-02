"""Prepare a scratch variant using the archived shelter trial as the parent."""
import hashlib
from pathlib import Path
import shutil
import subprocess as sp
import sys

here = Path(__file__).resolve().parent
base = Path("engine-core/experiments/shelter")
dest = Path(sys.argv[1]).resolve()
label = sys.argv[2]
if label not in ("order","value","combined"):
    raise ValueError("Unknown trial")
out = dest/label
out.mkdir()
build = (base/"build.sh").read_text()
if hashlib.sha256(build.encode()).hexdigest()!="eed48e75fe9d62d9cfb2050ac42bf7622c2f95a00222507e51bc3cc0aca3c207":
    raise ValueError("Changed shelter source")
prepare = build.split("cargo test --locked",1)[0]
sp.run(["bash","-c",prepare,"build.sh",str(out)],check=True)
root = out/"shelter/src"
src = root/"search.rs"
text = src.read_text()
if hashlib.sha256(text.encode()).hexdigest()!="4c2df4a12b370f5d7883d276dc71163c63a3b010e4becb9bfd1b06fb1ac226cf":
    raise ValueError("Changed search source")


def edit(old,new):
    global text
    if text.count(old)!=1:
        raise ValueError(old)
    text=text.replace(old,new)


edit("mod forks;", "mod forks;\nmod lifts;")
if label in ("order","combined"):
    edit("            } else if frame.killers[0] == code {", """            } else if lifts::develops(b, mv) {
                310_000
            } else if frame.killers[0] == code {""")
    edit("                    && !advanced\n                    && !self.frames[ply].killers","""                    && !advanced
                    && candidate.priority != 310_000
                    && !self.frames[ply].killers""")
if label in ("value","combined"):
    edit("                let base = self.evaluator.search_score(b);","""                let bonus = 24 * (i32::from(lifts::active(b, b.side))
                    - i32::from(lifts::active(b, 1 - b.side)));
                let base = self.evaluator.search_score(b) + bonus;""")
src.write_text(text)
shutil.copyfile(here/"lifts.rs",root/"search/lifts.rs")
