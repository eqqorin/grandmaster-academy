"""Execute the pinned independent chess.js replays with this study's file and node settings."""
from common import HERE,digest,require
import subprocess,sys

BASE=HERE.parent/'races'
PIN={'replay':'e55a028a04b7510d385591fdf94abad988cad2aa8a5c2ccac3ebd8335cb6e2c6',
     'tactics':'31d8aef338598bfd2cee6495528dfbe0bda91ab169f657199acf0488f3965856'}


def replay(which):
    path=BASE/(which+'.mjs')
    require(digest(path)==PIN[which])
    source=path.read_text()
    if which=='replay':
        check="assert.equal(h.NodesPerMove, '12000')"
        require(source.count(check)==1)
        source=source.replace(check,check.replace('12000','24000'))
        ms="assert.equal(h.MoveTimeMs, '150')"
        require(source.count(ms)==1)
        source=source.replace(ms,ms.replace('150','250'))
    subprocess.run(['node','--input-type=module'],input=source,text=True,cwd=HERE,check=True)


if __name__=='__main__':
    replay(sys.argv[1])
