from pathlib import Path
import sys
here=Path(__file__).resolve().parent
dst=Path(sys.argv[1])
f=dst/'src/escapes.rs'
s=f.read_text()
for old,new in [
('    minor: u64,','''    minor: u64,
    twice: u64,
    knight: u64,
    bishop: u64,
    queen: u64,'''),
('        map.all |= mask;', '''        map.twice |= map.all & mask;
        map.all |= mask;'''),
('            N | B => map.minor |= mask,','''            N => { map.knight |= mask; map.minor |= mask; }
            B => { map.bishop |= mask; map.minor |= mask; }
            Q => map.queen |= mask,'''),
('        (self.cost(b, 1 - b.side) - self.cost(b, b.side)).clamp(-180, 180)','''        let us = b.side;
        let them = 1 - us;
        let positional = (self.cost(b, them) - self.cost(b, us)).clamp(-180, 180);
        positional + pressure(b, us, self.0[us], self.0[them])
            - pressure(b, them, self.0[them], self.0[us])''')]:
    if s.count(old)!=1:
        raise ValueError(old)
    s=s.replace(old,new)
f.write_text(s+'\n'+(here/'pressure.rs').read_text())
