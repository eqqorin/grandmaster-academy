"""Construct the diagnostic entirely in a separate scratch crate."""
from pathlib import Path
import json,sys,shutil,hashlib

HERE=Path(__file__).resolve().parent
parent=Path(sys.argv[2])
e=Path('engine-core/experiments')
t=HERE/'trial'
f=t/'src/search.rs'

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def change(text, edits):
    for old, new in edits:
        if text.count(old)!=1:
            raise ValueError(old)
        text=text.replace(old,new)
    return text

if sys.argv[1]=='setup':
    if digest(parent/'target/release/uci')!=json.loads((e/'leaves/screen.json').read_text())['engines'][3]:
        raise ValueError('parent build')
    for name,h in json.loads((e/'firstpass/tests.json').read_text())['trial_sources'].items():
        if digest(parent/'src'/name)!=h:
            raise ValueError(name)
    t.mkdir()
    for file in ('Cargo.toml','Cargo.lock','build.rs','kpk_gen.rs'):
        shutil.copyfile(parent/file,t/file)
    for d in ('src','tests','net','book','weights'):
        shutil.copytree(parent/d,t/d)
    shutil.copyfile(HERE/'cost.rs',t/'src/search/cost.rs')
    f.write_text(change(f.read_text(),[
        ('mod forks;', 'mod forks;\nmod cost;'),
        ('    frames: Vec<Frame>,', '    cost: cost::RootCost,\n    frames: Vec<Frame>,'),
        ('            frames: (0..=MAX_PLY)', '            cost: cost::RootCost::default(),\n            frames: (0..=MAX_PLY)'),
    ])+'''
#[cfg(test)]
#[test]
fn expensive_alternative_at_root_only() -> Result<(), &'static str> {
    let b = Board::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")?;
    let mut s = Search::new(Vec::new(), f64::INFINITY, MAX_NODES, None, Table::new());
    s.order(&b, 1, 0, false);
    let winner = s.frames[1].moves[0].mv.code();
    let hint = s.frames[1].moves.last().ok_or("no moves")?.mv.code();
    s.cost.begin();
    s.cost.visit(hint, 250);
    s.cost.commit(winner);
    s.order(&b, 0, winner, false);
    assert_eq!(s.frames[0].moves[0].mv.code(), winner);
    assert_eq!(s.frames[0].moves[1].mv.code(), hint, "missing cost priority");
    assert_eq!(s.frames[0].moves[1].priority, 0);
    s.order(&b, 1, 0, false);
    assert_eq!(s.frames[1].moves.last().ok_or("no moves")?.mv.code(), hint);
    Ok(())
}
''')
elif sys.argv[1]=='apply':
    if 'missing cost priority' not in (HERE/'red.log').read_text():
        raise ValueError('expected red test')
    f.write_text(change(f.read_text(),[
        ('            let value = self.negamax(b, depth, 0, alpha, beta)?;', '''            self.cost.begin();
            let value = self.negamax(b, depth, 0, alpha, beta)?;'''),
        ('                return Some(value);\n            }\n        }\n    }\n\n    fn order(','''                if depth >= 3 {
                    let winner = self.frames[0].pv.first().map_or(0, |mv| mv.code());
                    self.cost.commit(winner);
                }
                return Some(value);
            }
        }
    }

    fn order('''),
        ('        frame.moves.sort_unstable_by_key(|m| -m.priority);', '''        if ply == 0 && !captures_only && self.cost.hint() != 0 {
            let hint = self.cost.hint();
            frame.moves.sort_unstable_by_key(|m| {
                if m.quiet && m.mv.code() == hint {
                    -m.priority.max(375_000)
                } else {
                    -m.priority
                }
            });
        } else {
            frame.moves.sort_unstable_by_key(|m| -m.priority);
        }'''),
        ('            legal += 1;\n            let next = depth - 1;', '''            legal += 1;
            let start = self.nodes;
            let next = depth - 1;'''),
        ('            let score = result?;\n            if score > best {\n                best = score;\n                best_move = mv.code();', '''            let score = result?;
            if ply == 0 && depth >= 3 && candidate.quiet {
                self.cost.visit(mv.code(), self.nodes - start);
            }
            if score > best {
                best = score;
                best_move = mv.code();''')
    ]))
else:
    raise ValueError('unknown mode')
