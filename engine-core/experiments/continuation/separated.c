// Offline WDL exercises for two non-adjacent white pawns. Link only the research tool to Fathom.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>
#include "tbprobe.h"

typedef uint64_t U;
static U bit(unsigned i) { return UINT64_C(1) << i; }
static int file(int s) { return s & 7; }
static int rank(int s) { return s >> 3; }
static int sgn(int x) { return (x>0)-(x<0); }

static bool attacked(int kind, int piece, int white, U blockers) {
    int dx=file(white)-file(piece), dy=rank(white)-rank(piece);
    if (kind==1) return abs(dx)*abs(dy)==2;
    if (kind==2 ? abs(dx)!=abs(dy) : dx && dy) return false;
    int step=sgn(dx)+8*sgn(dy);
    for (int s=piece+step; s!=white; s+=step)
        if (bit(s) & blockers) return false;
    return true;
}

static bool pawn_attacks(int p,int k) {
    return rank(k)==rank(p)+1 && abs(file(k)-file(p))==1;
}

static bool scan(int kind,int layout) {
    unsigned count=0, moves=0, win=0, draw=0, conditional=0;
    for (int col=0;col<6;col++) {
        int a=32+col+8*(layout&1), b=34+col+8*(layout>>1);
        U pawns=bit(a)|bit(b);
        for (int wk=0;wk<64;wk++) for (int bk=0;bk<64;bk++) {
            U kings=bit(wk)|bit(bk);
            if ((kings&pawns) || (abs(file(wk)-file(bk))<2 && abs(rank(wk)-rank(bk))<2)
                || pawn_attacks(a,bk) || pawn_attacks(b,bk)) continue;
            for (int unit=0;unit<64;unit++) {
                U u=bit(unit);
                if ((u&(kings|pawns)) || attacked(kind,unit,wk,pawns|bit(bk))) continue;
                U w=bit(wk)|pawns, black=bit(bk)|u;
                U rook=kind==3?u:0, bishop=kind==2?u:0, knight=kind==1?u:0;
                unsigned v=tb_probe_wdl(w,black,kings,0,rook,bishop,knight,pawns,0,0,0,true);
                if (v>TB_WIN) return false;
                count++;
                if (v!=TB_WIN && v!=TB_DRAW) continue;
                struct TbRootMoves choices;
                if (!tb_probe_root_wdl(w,black,kings,0,rook,bishop,knight,pawns,0,0,0,true,true,&choices)
                     || choices.size>12) return false;
                if (choices.size<3) continue;
                unsigned best=0, winners=0, key=0, ambiguous=0;
                for (unsigned i=0;i<choices.size;i++) {
                    const struct TbRootMove *mv=&choices.moves[i];
                    int r=mv->tbRank;
                    if ((r && abs(r)!=1000 && abs(r)!=899) || TB_MOVE_PROMOTES(mv->move)) return false;
                    if (abs(r)==899) ambiguous++;
                    unsigned value=r>0?4:r<0?0:2;
                    if (value>best) { best=value; winners=0; }
                    if (value==best) { winners++; key=mv->move; }
                }
                moves+=choices.size;
                if (ambiguous) { conditional++; continue; }
                if (best!=v) return false;
                if (winners!=1) continue;
                unsigned char row[10]={kind,layout,col,wk,bk,unit,TB_MOVE_FROM(key),TB_MOVE_TO(key),v,choices.size};
                if (fwrite(row,1,10,stdout)!=10) return false;
                if (v==TB_WIN) win++; else draw++;
            }
        }
    }
    fprintf(stderr,"%d %d %u %u %u %u %u\n",kind,layout,count,moves,win,draw,conditional);
    return true;
}

int main(int argc,char **argv) {
    if (argc!=3 || !tb_init(argv[1]) || TB_LARGEST!=5) return 2;
    int kind=atoi(argv[2]);
    if (kind<1 || kind>3) return 3;
    for(int layout=0;layout<4;layout++) if(!scan(kind,layout)) return 4;
    tb_free();
    return fflush(stdout)?5:0;
}
