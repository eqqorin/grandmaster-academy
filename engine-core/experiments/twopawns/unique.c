/* Enumerate positions with exactly one winning move or defensive draw.
 * Use an offline Fathom checkout for both legal moves and independent WDL. */
#include "tbprobe.c"
#include <stdio.h>
#include <stdlib.h>
static unsigned classify(const Pos *s){
    return tb_probe_wdl(s->white,s->black,s->kings,s->queens,s->rooks,s->bishops,
        s->knights,s->pawns,0,0,0,s->turn);
}
int main(int argc,char **argv){
    if(argc!=3 || !tb_init(argv[1]))return 2;
    FILE *dest=fopen(argv[2],"wbx");
    if(!dest)return 3;
    unsigned tested=0,solutions[2]={0,0};
    for(int hi=9;hi<56;hi++)for(int lo=8;lo<hi;lo++)
    for(int us=0;us<64;us++)for(int them=0;them<64;them++)for(int side=0;side<2;side++){
        uint64_t pawns=(UINT64_C(1)<<lo)|(UINT64_C(1)<<hi);
        uint64_t wk=UINT64_C(1)<<us,bk=UINT64_C(1)<<them;
        Pos pos={.white=wk|pawns,.black=bk,.pawns=pawns,.kings=wk|bk,.turn=!side};
        if((pawns&(wk|bk))||wk==bk||!is_valid(&pos))continue;
        tested++;
        unsigned wdl=classify(&pos);
        if(wdl==TB_RESULT_FAILED)return 4;
        if(wdl!=(side?TB_DRAW:TB_WIN))continue;
        TbMove moves[TB_MAX_MOVES], good=0;
        TbMove *end=gen_legal(&pos,moves);
        if(end-moves<3)continue;
        for(TbMove *m=moves;m!=end;m++){
            Pos child;
            if(!do_move(&child,&pos,*m))return 5;
            unsigned v=classify(&child);
            if(v==TB_RESULT_FAILED)return 6;
            if(v==(side?TB_DRAW:TB_LOSS)){
                if(good){good=0;break;}
                good=*m;
            }
        }
        if(good){
            uint8_t row[8]={lo,hi,us,them,side,TB_MOVE_FROM(good),TB_MOVE_TO(good),TB_MOVE_PROMOTES(good)};
            if(fwrite(row,8,1,dest)!=1)return 7;
            solutions[side]++;
        }
    }
    if(fclose(dest)!=0)return 8;
    printf("{\"legal\":%u,\"winOnly\":%u,\"drawOnly\":%u}\n",tested,solutions[0],solutions[1]);
    return tested!=7438086;
}
