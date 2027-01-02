// Standalone auditor. No shared legal move routines with the generator,
// no writes to the generated data, no tablebase dependency in the engine.
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
using Mask = std::uint64_t;
extern "C" int prepare_table();
extern "C" unsigned raw_wdl(Mask,Mask,Mask,Mask,Mask,Mask,Mask,unsigned);

Mask bit(int s) { return Mask(1)<<s; }
bool legal(int p, int w, int b, int r, int turn) {
    if (__builtin_popcountll(bit(w)|bit(b)|bit(p)|bit(r))!=4) return false;
    if (std::abs(w/8-b/8)<2 && std::abs(w%8-b%8)<2) return false;
    if (!turn) return (b/8!=p/8+1 || std::abs(b%8-p%8)!=1);
    if (w/8!=r/8 && w%8!=r%8) return true;
    int step = (w>r ? 1 : -1)*(w/8==r/8 ? 1 : 8);
    for (int s=r+step; s!=w; s+=step) if (s==b || s==p) return true;
    return false;
}
int main(int argc,char** argv) {
    if (argc!=2 || !prepare_table()) return 2;
    auto file=std::fopen(argv[1],"rb");
    if (!file) return 3;
    int byte=0, total=0, known=0, flags=0, wrong=0, invalid=0;
    std::printf("{\"examples\":[");
    for (unsigned i=0; i<24u*524288; ++i) {
        if (!(i%8)) { byte=std::fgetc(file); assert(byte!=EOF); }
        const bool marked=(byte>>(i%8))&1;
        int p=8+8*(i>>21)+((i>>19)%4), w=(i>>13)%64, b=(i>>7)%64, r=(i>>1)%64;
        if (!legal(p,w,b,r,i%2)) {
            invalid+=marked;
            continue;
        }
        const unsigned v=raw_wdl(bit(w)|bit(p),bit(b)|bit(r),bit(w)|bit(b),bit(r),0,0,bit(p),i%2);
        if (v!=0 && v!=2 && v!=4) return 4;
        ++total;
        known+=v==2;
        flags+=marked;
        if (marked && v!=2 && ++wrong<=12)
            std::printf("%s[%d,%d,%d,%d,%u,%u]",wrong==1 ? "" : ",",p,w,b,r,i%2,v);
    }
    if (std::fgetc(file)!=EOF || std::fclose(file)) return 5;
    std::printf("],\"legal\":%d,\"draws\":%d,\"flags\":%d,\"false\":%d,\"illegal\":%d}\n",
                total,known,flags,wrong,invalid);
    return (wrong || invalid || !flags) ? 1 : 0;
}
