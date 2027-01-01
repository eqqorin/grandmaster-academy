// Compile inside a disposable copy of the engine crate. Verify every entry
// against external WDL and the minimax recurrence using real engine moves.
fn main() -> Result<(),Box<dyn std::error::Error>>{
    use board::{K,R,Q};
    use std::io::Write;
    let oracle=std::fs::read("labels.bin")?;
    assert_eq!(oracle.len(),1<<21);
    let mut labels=oracle.into_iter();
    let mut tested=[0u64;2];
    let mut won=[0u64;2];
    let mut edges=[0u64;2];
    let mut boundary=[0u64;2];
    let mut maximum=[0u8;2];
    let mut examples:[Vec<(u64,String,String,u8)>;4]=Default::default();
    for (q,piece) in [R,Q].into_iter().enumerate(){
        for color in 0..2 {
            for def in 0..2 {
                for a in 0usize..64 { for d in 0usize..64 { for p in 0usize..64 {
                    let label=labels.next().ok_or("short oracle")?;
                    if a==p || d==p || a==d {assert_eq!(label,0);continue;}
                    let mut pos=Board{pieces:[[0;6];2],occ:[0;2],side:def^color,rights:0,ep:None,half:0,full:1,key:0,pawn_key:0};
                    pos.pieces[color][K]=1<<a;
                    pos.pieces[color][piece]=1<<p;
                    pos.pieces[1-color][K]=1<<d;
                    pos.occ[color]=(1<<a)|(1<<p);
                    pos.occ[1-color]=1<<d;
                    if pos.checked(1-pos.side){assert_eq!(label,0);continue;}
                    assert_ne!(label,0);
                    assert!(major::supported(&pos));
                    let t=major::probe(&pos);
                    tested[q]+=1;
                    assert_eq!(label,1+u8::from(t!=0), "WDL for {}",pos.to_fen());
                    let mut best=0;
                    let mut unique=None;
                    let mut legal=0usize;
                    let mut saves=0usize;
                    let mut child=pos;
                    pos.legal_moves(|mv|{
                        let undo=child.make_move(mv);
                        legal+=1;
                        let v=if major::supported(&child) {major::probe(&child)} else {0};
                        child.unmake_move(undo);
                        if v==0 {saves+=1;}
                        if (def==0 && v!=0 && (best==0 || v<best)) || (def==1&&v>best) {
                            best=v;
                            unique=Some(mv);
                        }else if v==best{unique=None;}
                    });
                    edges[q]+=legal as u64;
                    let expected=if legal==0 {u8::from(pos.in_check())}
                        else if best==0 || (def==1&&saves>0) {0} else {best+1};
                    assert_eq!(t,expected,"distance recurrence for {}",pos.to_fen());
                    if t==0 {continue;}
                    won[q]+=1;
                    maximum[q]=maximum[q].max(t-1);
                    if t==1 {continue;}
                    let mut clock=pos;
                    clock.half=101-u32::from(t);
                    assert_eq!(major::probe(&clock),t);
                    let (chosen,reply)=major::step(&clock,t).ok_or("missing successor")?;
                    assert_eq!(major::probe(&reply),t-1);
                    clock.half+=1;
                    assert_eq!(major::probe(&clock),0);
                    boundary[q]+=2;
                    if let Some(m)=unique{
                        assert_eq!(chosen.uci(),m.uci());
                        // Unique under all reflections and rotation. Alternate colors.
                        if d%8>3 || d/8>d%8 || (d%8==d/8 && (a/8>a%8 || (a/8==a%8 && p/8>p%8))) || legal<3 || t<5 {continue;}
                        let mut x=(p*4096+a*64+d) as u64;
                        x=(x^(x>>11)).wrapping_mul(0x9e3779b97f4a7c15);
                        x=(x^(x>>32)).wrapping_mul(0x94d049bb133111eb);
                        if color!=(x as usize&1){continue;}
                        pos.half=(101-usize::from(t)+def) as u32;
                        examples[2*q+def].push((x,pos.to_fen(),m.uci(),t-1));
                    }
                }}}
            }
        }
    }
    assert!(labels.next().is_none());
    let mut f=std::io::BufWriter::new(std::fs::File::create("cases.json")?);
    writeln!(f,"[")?;
    for (i,rows) in examples.iter_mut().enumerate(){
        rows.sort_unstable();
        assert!(rows.len()>=256);
        for (j,(_,fen,m,d)) in rows[..256].iter().enumerate() {
            writeln!(f,"[\"{fen}\",\"{m}\",{d},{}]{}",i%2,if i==3 && j==255{""}else{","})?;
        }
    }
    writeln!(f,"]")?;
    println!("{{\"order\":[\"rook\",\"queen\"],\"positions\":{tested:?},\"wins\":{won:?},\"legal_edges\":{edges:?},\"clock_checks\":{boundary:?},\"max_plies\":{maximum:?}}}");
    Ok(())
}
