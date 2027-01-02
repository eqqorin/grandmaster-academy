"""Construct the capture-history experiment from firstpass without the other edits."""
from pathlib import Path
import sys
import shutil
from build import HERE,prepare,require


def edit(path,changes):
    text=path.read_text()
    for before,after in changes:
        require(text.count(before)==1)
        text=text.replace(before,after)
    path.write_text(text)


def setup(parent,work):
    work.mkdir()
    src=prepare(parent,work).parent
    shutil.copyfile(HERE/'capture.rs',src/'search/capture.rs')
    edit(src/'search.rs',[
        ('mod correction;', 'mod correction;\nmod capture;'),
        ('    history: Box<', '    captures: capture::History,\n    history: Box<'),
        ('            history: Box::new', '            captures: capture::History::new(),\n            history: Box::new')
    ])
    with (src/'search.rs').open('a') as f:
        f.write((HERE/'capture_test.rs').read_text())


def apply(work):
    log=(work/'red.log').read_text()
    require('missing capture preference' in log and 'missing beta reward' in log)
    edit(work/'trial/src/search.rs',[
        ('band + exchange * 32 + (v * 8 + K - mv.kind) as i32',
         '''band + exchange * 32 + (v * 8 + K - mv.kind) as i32
                    + self.captures.priority(b.side, mv, v)'''),
        ('''            let score = result?;
            if score > best {
                best = score;
                best_move = mv.code();''','''            let score = result?;
            // A completed scout supplies a definite fail-low or cutoff.
            // Do not learn from checks, null subtrees or promotions.
            if !pv_node && !check && self.null_floor.is_none()
                && !candidate.quiet && mv.promote == 0
            {
                if let Some(taken) = victim(b, mv) {
                    self.captures.learn(b.side, mv, taken, depth, score >= beta);
                }
            }
            if score > best {
                best = score;
                best_move = mv.code();''')
    ])


if __name__=='__main__':
    parent,work=map(Path,sys.argv[2:])
    if sys.argv[1]=='setup':
        setup(parent,work)
    elif sys.argv[1]=='apply':
        apply(work)
    else:
        raise ValueError('mode')
