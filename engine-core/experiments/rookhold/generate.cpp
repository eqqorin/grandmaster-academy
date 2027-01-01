// Offline rule-based KR vs KP solver. No external probes or supplied outcomes.
// Normalize pawn to White on files a..d. The byte array is temporary. Only
// one bit per diagram (draw or abstain) crosses into the search prototype.
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>

namespace {
using Mask = std::uint64_t;
using Byte = std::uint8_t;
constexpr int count = 24 << 19;
enum Outcome : Byte { pending, white, black, draw, illegal };
Mask king[64], fan[64], between[64][64], cross[64];
Byte kpk[24 * 8192], packed[count / 8];
Outcome state[count];

constexpr Mask bit(int s) { return Mask(1) << s; }
int take(Mask &s) {
    const int i = __builtin_ctzll(s);
    s &= s - 1;
    return i;
}
int slot(int p) { return (p / 8 - 1) * 4 + p % 8; }
int index(int p, int w, int b, int r, int turn) {
    return (((slot(p)*64 + w)*64 + b)*64 + r)*2 + turn;
}
void init() {
    for (int x=0; x<64; ++x) for (int y=0; y<64; ++y) {
        if (x == y) continue;
        int dx = std::abs(x%8 - y%8), dy = std::abs(x/8 - y/8);
        if (std::max(dx,dy)==1) king[x] |= bit(y);
        if (dx==1 && y/8==x/8+1) fan[x] |= bit(y);
        if (dx && dy) continue;
        cross[x] |= bit(y);
        const int step = (dy ? 8 : 1) * (y>x ? 1 : -1);
        for (int q=x+step; q!=y; q+=step) between[x][y] |= bit(q);
    }
}
bool threat(int r, int w, Mask block) {
    return (cross[r] & bit(w)) && !(between[r][w] & block);
}
Outcome no_pawn(int w, int b, int r) {
    // After KxP or RxP: KR wins except immediate KxR and stalemate.
    Mask choices = king[w] & ~(king[b] | bit(b));
    if (choices & bit(r)) return draw;
    if (threat(r,w,bit(b))) return black;
    while (choices) if (!threat(r,take(choices),bit(b))) return black;
    return draw;
}
Outcome no_rook(int p, int w, int b) {
    if (p>=56) return ((king[b]&bit(p)) && !(king[w]&bit(p))) ? draw : white;
    if ((p&7)>3) { p ^= 7; w ^= 7; b ^= 7; }
    return kpk[((slot(p)*2+1)*64+w)*64+b] ? white : draw;
}
// At the promotion boundary the stronger material can still lose. Compute
// only the rook's winning attractor against a queen. The complements are
// positions where the pawn side can at least hold by promoting to a queen.
// Each mask groups all rook squares for the same (queen, kings) placement.
Mask queen[64], qloss[64][64][64], rwin[64][64][64];
bool attacks_king(int q, int b, Mask block) {
    return (queen[q]&bit(b)) && !(between[q][b]&block);
}
bool queen_loses(int q, int w, int b, int r) {
    const Mask bk=bit(b), wk=bit(w), qu=bit(q);
    Mask m=king[w]&~(qu|king[b]|bk);
    if (m&bit(r)) return false;
    bool legal=false;
    while (m) {
        int t=take(m);
        if (threat(r,t,bk|qu)) continue;
        if (!(rwin[q][t][b]&bit(r))) return false;
        legal=true;
    }
    m=queen[q]&~(wk|bk);
    while (m) {
        int t=take(m);
        if (between[q][t]&(wk|bk|bit(r))) continue;
        if (t==r) return false;
        if (threat(r,w,bk|bit(t))) continue;
        if (!(rwin[t][w][b]&bit(r))) return false;
        legal=true;
    }
    return legal || threat(r,w,bk|qu);
}
bool rook_wins(int q, int w, int b, int r) {
    const Mask wk=bit(w), bk=bit(b), qu=bit(q), rook=bit(r);
    if (threat(r,q,wk|bk) && no_pawn(w,b,q)==black) return true;
    Mask m=king[b]&~(king[w]|wk|rook);
    if ((m&qu) && no_pawn(w,q,r)==black) return true;
    m &= ~qu;
    while (m) {
        int t=take(m);
        if ((qloss[q][w][t]&rook) && !attacks_king(q,t,wk|rook)) return true;
    }
    m=qloss[q][w][b]&cross[r]&~(wk|bk|qu);
    while (m) {
        int t=take(m);
        if (!(between[r][t]&(wk|bk|qu)) && !attacks_king(q,b,wk|bit(t))) return true;
    }
    return false;
}
void queen_boundary() {
    for (int x=0; x<64; ++x) {
        queen[x]=cross[x];
        for (int y=0; y<64; ++y) {
            if (x==y || std::abs(x/8-y/8)!=std::abs(x%8-y%8)) continue;
            queen[x]|=bit(y);
            const int step=(y/8>x/8 ? 8 : -8)+(y%8>x%8 ? 1 : -1);
            for (int s=x+step; s!=y; s+=step) between[x][y]|=bit(s);
        }
    }
    // Add only proven wins, until both sets stabilize.
    for (;;) {
        int added=0;
        for (int q=0; q<64; ++q) for (int w=0; w<64; ++w) for (int b=0; b<64; ++b) {
            if (q==w || q==b || b==w || (king[b]&bit(w))) continue;
            Mask candidates=~(bit(q)|bit(w)|bit(b)|qloss[q][w][b]);
            while (candidates) {
                const int r=take(candidates);
                if (!attacks_king(q,b,bit(w)|bit(r)) && queen_loses(q,w,b,r)) {
                    qloss[q][w][b]|=bit(r);
                    ++added;
                }
            }
            candidates=~(bit(q)|bit(w)|bit(b)|rwin[q][w][b]);
            while (candidates) {
                const int r=take(candidates);
                if (!threat(r,w,bit(b)|bit(q)) && rook_wins(q,w,b,r)) {
                    rwin[q][w][b]|=bit(r);
                    ++added;
                }
            }
        }
        if (!added) break;
    }
}

int stage = 0;
Outcome promote(int q, int w, int b, int r) {
    const bool covered = king[w]&bit(q);
    if (!covered && (king[b]&bit(q))) return black;
    if (threat(r,q,bit(b)|bit(w))) {
        // RxQ may be followed immediately by KxR.
        return no_pawn(w,b,q);
    }
    // Bound a free promotion in both directions. Require a draw under
    // both assumptions rather than using a queen versus rook heuristic.
    if (stage==0) return white;
    if (stage==1) return black;
    return (rwin[q][w][b]&bit(r)) ? black : white;
}
Outcome advance(int p, int w, int b, int r) {
    const Mask wk=bit(w), bk=bit(b), pawn=bit(p), rook=bit(r);
    bool legal=false, unsettled=false, hold=false;
    auto child = [&](Outcome o) {
        assert(o!=illegal);
        legal=true;
        unsettled |= (o==pending);
        hold |= (o==draw);
        return o==white;
    };
    Mask m = king[w] & ~(pawn|king[b]|bk);
    while (m) {
        int t=take(m);
        if (t==r) {
            if (child(no_rook(p,t,b))) return white;
        } else if (!threat(r,t,bk|pawn) && child(state[index(p,t,b,r,1)])) {
            return white;
        }
    }
    if ((fan[p]&rook) && child(no_rook(r,w,b))) return white;
    int q=p+8;
    if (!(bit(q)&(wk|bk|rook))) {
        if (!threat(r,w,bk|bit(q)) &&
            child(q>=56 ? promote(q,w,b,r) : state[index(q,w,b,r,1)])) return white;
        if (p<16 && !(bit(q+8)&(wk|bk|rook)) && !threat(r,w,bk|bit(q+8))
            && child(state[index(q+8,w,b,r,1)])) return white;
    }
    if (!legal) return threat(r,w,bk|pawn) ? black : draw;
    return unsettled ? pending : hold ? draw : black;
}
Outcome defend(int p, int w, int b, int r) {
    const Mask wk=bit(w), bk=bit(b), pawn=bit(p), rook=bit(r);
    bool legal=false, unsettled=false, hold=false;
    auto child = [&](Outcome o) {
        assert(o!=illegal);
        legal=true;
        unsettled |= (o==pending);
        hold |= (o==draw);
        return o==black;
    };
    Mask m=king[b] & ~(rook|king[w]|wk|fan[p]);
    while (m) {
        int t=take(m);
        if (child(t==p ? no_pawn(w,t,r) : state[index(p,w,t,r,0)])) return black;
    }
    const bool check = fan[p]&bk;
    if (threat(r,p,bk|wk) && child(no_pawn(w,b,p))) return black;
    if (!check) {
        m=cross[r] & ~(wk|bk|pawn);
        while (m) {
            int t=take(m);
            if (!(between[r][t]&(wk|bk|pawn)) && child(state[index(p,w,b,t,0)])) return black;
        }
    }
    if (!legal) return check ? white : draw;
    return unsettled ? pending : hold ? draw : white;
}
void solve(int p) {
    std::vector<int> todo;
    for (int w=0; w<64; ++w) for (int b=0; b<64; ++b) for (int r=0; r<64; ++r) {
        bool bad = w==b || (king[w]&bit(b)) || ((bit(w)|bit(b))&(bit(p)|bit(r))) || p==r;
        int a=index(p,w,b,r,0);
        if (bad || (fan[p]&bit(b))) state[a]=illegal;
        else todo.push_back(a);
        if (bad || threat(r,w,bit(b)|bit(p))) state[a+1]=illegal;
        else todo.push_back(a+1);
    }
    while (!todo.empty()) {
        size_t remaining=0;
        for (int id : todo) {
            int w=(id>>13)&63, b=(id>>7)&63, r=(id>>1)&63;
            state[id]=(id&1) ? defend(p,w,b,r) : advance(p,w,b,r);
            if (state[id]==pending) todo[remaining++]=id;
        }
        if (remaining==todo.size()) break;
        todo.resize(remaining);
    }
    // Each player can keep play in this closed set or enter a known draw.
    for (int id : todo) state[id]=draw;
}
}
int main(int argc, char** argv) {
    if (argc!=5) return 1;
    FILE* source=std::fopen(argv[1],"rb");
    if (!source || std::fread(kpk,1,sizeof kpk,source)!=sizeof kpk ||
        std::fgetc(source)!=EOF || std::fclose(source)) return 2;
    init();
    int flags=0;
    static Byte optimistic[count/8];
    for (int pass=0; pass<3; ++pass) {
        stage=pass;
        if (pass==2) {
            queen_boundary();
            std::copy_n(optimistic,count/8,packed);
        }
        std::fill_n(state,count,pending);
        for (int rank=6; rank>0; --rank) for (int file=0; file<4; ++file)
            solve(rank*8+file);
        flags=0;
        for (int i=0; i<count; ++i) {
            assert(state[i]!=pending);
            if (!pass && state[i]==draw) packed[i>>3] |= 1<<(i&7);
            if (pass && state[i]!=draw) packed[i>>3] &= ~(1<<(i&7));
            flags+=(packed[i>>3]>>(i&7))&1;
        }
        if (!pass) std::copy_n(packed,count/8,optimistic);
        FILE* out=std::fopen(argv[2+pass],"wbx");
        if (!out || std::fwrite(packed,1,sizeof packed,out)!=sizeof packed || std::fclose(out)) return 3;
        std::printf("%d draw flags\n",flags);
    }
}
