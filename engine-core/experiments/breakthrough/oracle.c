/* Offline independent win/draw/loss labels. 0 = illegal, 1 = drawn, 2 = won. */
#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <tbprobe.h>
static uint64_t bit(int i){return UINT64_C(1)<<i;}
int main(int argc,char **argv){
    if(argc!=2||!tb_init(argv[1]))return 2;
    for(int q=0;q<2;q++)for(int c=0;c<2;c++)for(int def=0;def<2;def++)
    for(int a=0;a<64;a++)for(int b=0;b<64;b++)for(int p=0;p<64;p++){
        int x=p%8,y=p/8,dx=b%8-x,dy=b/8-y;
        int check=dx==0||dy==0||(q&&abs(dx)==abs(dy));
        if(check){
            int sx=(dx>0)-(dx<0),sy=(dy>0)-(dy<0);
            for(int s=p+sx+8*sy;s!=b && b!=p;s+=sx+8*sy)if(s==a)check=0;
        }
        if(a==p||b==p||(abs(a%8-b%8)<=1&&abs(a/8-b/8)<=1)||(!def&&check)){
            putchar(0);continue;
        }
        uint64_t us=bit(a)|bit(p),them=bit(b);
        unsigned v=tb_probe_wdl(c?them:us,c?us:them,bit(a)|bit(b),
                        q?bit(p):0,q?0:bit(p),0,0,0,0,0,0,c==def);
        if(v!=TB_DRAW&&v!=(def?TB_LOSS:TB_WIN))return 3;
        putchar(v==TB_DRAW?1:2);
    }
    tb_free();
    return ferror(stdout)!=0;
}
