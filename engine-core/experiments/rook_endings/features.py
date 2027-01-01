"""Reproduce the offline feature comparison without modifying the release binary."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from screen import CORE, TARGETS, measure, puzzles

MODES = [
    'default', 'adaptive-pruning', 'trend-pruning', 'reply-ordering', 'correction-history',
    'positional-trial', 'pressure-eval', 'hybrid-eval', 'fork-frontier', 'probcut',
    'razoring', 'uci-hints', '*', 'reply-ordering,correction-history,trend-pruning,adaptive-pruning',
    'positional-trial,pressure-eval,hybrid-eval',
]


def compare():
    cases = [row for row in puzzles() if row[0] in TARGETS]
    out = {}
    with TemporaryDirectory() as folder:
        env = dict(os.environ, CARGO_TARGET_DIR=folder, CARGO_PROFILE_DEV_OPT_LEVEL='1',
                   CARGO_PROFILE_DEV_DEBUG='0', CARGO_PROFILE_DEV_INCREMENTAL='false')
        for mode in MODES:
            cmd = ['cargo', 'build', '--bin', 'uci', '--offline', '--locked']
            if mode == '*':
                cmd.append('--all-features')
            elif mode != 'default':
                cmd.extend(['--features', mode])
            subprocess.run(cmd, cwd=CORE, check=True, env=env)
            rows = measure(Path(folder) / 'debug/uci', cases, [10000, 20000])
            out[mode] = {budget: {key: record['played'] for key, record in data['diagrams'].items()}
                         for budget, data in rows.items()}
    return out


if __name__ == '__main__':
    print(json.dumps(compare(), indent=2))
