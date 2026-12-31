// Test-only bridge for probing the successor positions supplied by Rust.
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>
#include "tbprobe.h"

int prepare_table(void) {
    const char *root=getenv("SYZYGY_DIR");
    return root && tb_init(root) && TB_LARGEST==5;
}
unsigned raw_wdl(uint64_t w,uint64_t b,uint64_t k,uint64_t r,uint64_t bishop,
                 uint64_t n,uint64_t p,unsigned side) {
    return tb_probe_wdl(w,b,k,0,r,bishop,n,p,0,0,0,side==0);
}
