/* Compare every legal white-pawn configuration to the local Syzygy WDL oracle. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <tbprobe.h>
static unsigned char table[1128][2][64][64];
static uint64_t bit(int i) { return UINT64_C(1)<<i; }
static int attacks(int p, int k) {return p/8+1==k/8 && abs(p%8-k%8)==1;}
int main(int argc,char**argv){
    if(argc!=3||!tb_init(argv[1]))return 2;
    FILE *file=fopen(argv[2],"rb");
    if(!file||fread(table,1,sizeof table,file)!=sizeof table||fgetc(file)!=EOF)return 3;
    fclose(file);
    unsigned count[2][2]={{0}},bad=0,idx=0,peak=0;
    for(int q=9;q<56;q++)for(int p=8;p<q;p++,idx++)for(int side=0;side<2;side++)
    for(int a=0;a<64;a++)for(int b=0;b<64;b++){
        if(a==p||a==q||b==p||b==q||(abs(a%8-b%8)<=1&&abs(a/8-b/8)<=1))continue;
        if(!side&&(attacks(p,b)||attacks(q,b)))continue;
        uint64_t pawns=bit(p)|bit(q);
        unsigned wdl=tb_probe_wdl(bit(a)|pawns,bit(b),bit(a)|bit(b),0,0,0,0,pawns,0,0,0,!side);
        if(wdl!=TB_DRAW&&wdl!=(side?TB_LOSS:TB_WIN))return 4;
        unsigned d=table[idx][side][a][b];
        if(d>peak)peak=d;
        count[side][wdl!=TB_DRAW]++;
        if((d>0)!=(wdl!=TB_DRAW)){
            if(bad<10)fprintf(stderr,"p%d q%d wk%d bk%d defend%d dist%u wdl%u\n",p,q,a,b,side,d,wdl);
            bad++;
        }
    }
    printf("{\"attacking\":{\"draw\":%u,\"win\":%u},\"defending\":{\"draw\":%u,\"loss\":%u},\"maxDistance\":%u,\"differences\":%u}\n",count[0][0],count[0][1],count[1][0],count[1][1],peak,bad);
    return bad!=0;
}
