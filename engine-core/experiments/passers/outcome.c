// Offline post-match diagnostic. Compile against Fathom, never link into Crownforge.
// For each exercise, probe the root and all legal first moves from White's perspective.
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "tbprobe.h"

static uint64_t bit(unsigned i) { return UINT64_C(1) << i; }
static int signum(int n) { return (n > 0) - (n < 0); }

static int assess(const unsigned char *r, unsigned char *out) {
    if (r[0]<1 || r[0]>3 || r[1]>2 || r[2]>=7 || r[3]>=64 || r[4]>=64 ||
        r[5]>=64 || r[6]<40 || r[6]>47 || !r[7]) return 0;
    const uint64_t p=bit(r[2]+(r[1]==0?32:40)) | bit(r[2]+(r[1]==1?33:41));
    const uint64_t w=bit(r[3])|p, b=bit(r[4])|bit(r[5]), kings=bit(r[3])|bit(r[4]);
    if (__builtin_popcountll(w|b)!=5 || !(p & bit(r[6]))) return 0;
    const uint64_t n=r[0]==1?bit(r[5]):0;
    const uint64_t bishop=r[0]==2?bit(r[5]):0;
    const uint64_t rook=r[0]==3?bit(r[5]):0;
    const unsigned root=tb_probe_wdl(w,b,kings,0,rook,bishop,n,p,0,0,0,true);
    struct TbRootMoves choices;
    if (root>TB_WIN || !tb_probe_root_wdl(w,b,kings,0,rook,bishop,n,p,0,0,0,true,true,&choices)
        || choices.size==0 || choices.size>12) return 0;
    unsigned wins=0, keys=0, conditional=0, key=0;
    int best=-1;
    for (unsigned i=0; i<choices.size; i++) {
        const struct TbRootMove *move=&choices.moves[i];
        const int rank=move->tbRank;
        if (rank!=0 && abs(rank)!=1000 && abs(rank)!=899) return 0;
        const int v=signum(rank);
        wins+=v>0;
        conditional+=abs(rank)==899;
        if (v>best) best=v;
        if (TB_MOVE_FROM(move->move)==r[6] && TB_MOVE_TO(move->move)==r[6]+8) {
            keys++;
            key=(unsigned)(2+v*(abs(rank)==1000?2:1));
        }
    }
    if (keys!=1 || signum((int)root-2)!=best) return 0;
    out[0]=(unsigned char)choices.size;
    out[1]=(unsigned char)root;
    out[2]=(unsigned char)key;
    out[3]=(unsigned char)wins;
    out[4]=(unsigned char)conditional;
    return 1;
}

int main(int argc, char **argv) {
    if (argc!=2 || !tb_init(argv[1]) || TB_LARGEST!=5) return 2;
    unsigned char row[8], last[8]={0}, out[5];
    unsigned long count=0;
    for (;;) {
        size_t n=fread(row,1,8,stdin);
        if (!n && feof(stdin)) break;
        if (n!=8 || memcmp(row,last,6)<=0 || !assess(row,out)) {
            fprintf(stderr,"Invalid input or incomplete probe at row %lu\n",count+1);
            return 3;
        }
        if (fwrite(out,1,5,stdout)!=5) return 4;
        memcpy(last,row,8);
        count++;
    }
    tb_free();
    fprintf(stderr,"%lu checked\n",count);
    return count && !fflush(stdout) ? 0 : 5;
}
