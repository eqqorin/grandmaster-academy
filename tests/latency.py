"""Timing harness for the deployed client with a deliberately slow, local test transport."""
import os
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True,service_workers='block')
    a.route('https://*.supabase.co/**',lambda r:r.abort())
    a.set_default_timeout(9000)
    errors=[]
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.add_init_script("""
    const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
    const test=window.latency = {requests:[],room:{id:'a148b38a-e3dd-4bf6-b68d-8327cefb6622',white:'White',black:'Black',seconds:600,inc:0,side:'w',rated:false,waiting:false,result:null,white_ms:600000,black_ms:600000,version:1,moves:[]}};
    window.WebSocket=class {
      constructor(url){this.readyState=1; test.ws=this;}
      packet(version){this.onmessage({data:JSON.stringify({topic:"realtime:academy:"+test.room.id,event:'broadcast',payload:{event:'changed',payload:{v:version}}})})}
      close(){this.readyState=3;}
    }
    const original=window.fetch;
    window.fetch=async(url,params={})=>{
      if(!String(url).includes('academy-public'))return original(url,params);
      const body=JSON.parse(params.body), t=performance.now();
      if(['lobby','move','read'].includes(body.op) && new URL(url).searchParams.get('forceFunctionRegion')!=='us-east-1')throw Error('Unexpected route');
      if(body.op==='lobby')return Response.json({active:test.room.id});
      if(body.op==='read'){
        test.requests.push({at:t,op:'read'});
        const data=structuredClone(test.room);
        // Deliberately deliver stale data even when the request was cancelled.
        params.signal.addEventListener("abort",()=>test.aborted=true);
        await delay(test.slow ? 650 : 60);
        return Response.json(data);
      }
      if(body.op==='move'){
        test.requests.push({at:t,op:'move',move:body.move,version:body.version});
        await delay(80);
        if(test.reject) return Response.json({error:"Stale game"},{status:400});
        test.ws.packet(test.room.version+1);
        test.room.moves.push(body.move);
        test.room.version++;
        return Response.json(test.room);
      }
      return Response.json({});
    };
    """)
    member_open(a,'http://127.0.0.1:8105/?go=online')
    expect(a.locator("#gameStatus")).to_contain_text("Your move")
    a.evaluate("""()=>{latency.slow=true;reconnect.click()}""")
    a.wait_for_timeout(60)
    first=a.evaluate("""async()=>{
       const tap=s=>liveBoard.querySelector('[data-square="'+s+'"]').click();
       const start=performance.now();
       tap('e2');tap('e4');
       const visible=liveBoard.querySelector('[data-square=e4]').dataset.pieceSignature==='wp';
       await new Promise(r=>setTimeout(r,850));
       const move=latency.requests.find(q=>q.op==='move');
       return {instant:visible,dispatchMs:Math.round(move.at-start),submitted:move.move};
    }""")
    print(first,flush=True)
    assert first['instant'] and first['dispatchMs']<600 and first['submitted']=='e2e4'
    assert a.evaluate("latency.aborted && latency.requests.length===3")
    expect(a.locator('#liveMoves')).to_have_text('1. e4')
    expect(a.locator("#gameStatus")).to_contain_text("Opponent")
    second=a.evaluate("""async()=>{
       latency.slow=false;
       latency.room.moves.push('e7e5');
       latency.room.version++;
       const start=performance.now();
       latency.ws.packet(latency.room.version);
       const elapsed=await new Promise(resolve=>{
         const obs=new MutationObserver(()=>{if(liveMoves.textContent.includes('e5')){obs.disconnect();resolve(performance.now()-start)}});
         obs.observe(liveMoves,{childList:true});
         setTimeout(()=>resolve(9999),2000);
       });
       return {hintToReadMs:Math.round(latency.requests.at(-1).at-start),replyVisibleMs:Math.round(elapsed)};
    }""")
    print(second,flush=True)
    assert second['replyVisibleMs']<1000
    expect(a.locator('#liveMoves')).to_have_text('1. e4 e5')
    # Repeated notifications cannot apply moves or amplify a burst into a read per packet.
    a.evaluate("""()=>{
      latency.ws.packet(3);
      latency.ws.packet('4');
      for(let i=0;i<40;i++)latency.ws.packet(4);
    }""")
    a.wait_for_timeout(250)
    assert a.evaluate('latency.requests.length===5')
    expect(a.locator('#liveMoves')).to_have_text('1. e4 e5')
    a.evaluate("""()=>{
      latency.reject=true;
      for(const s of ['g1','f3'])liveBoard.querySelector('[data-square='+s+']').click();
    }""")
    expect(a.locator("#liveBoard [data-square=f3]")).to_have_attribute('data-piece-signature','wn')
    expect(a.locator("#liveBoard [data-square=g1]")).to_have_attribute('data-piece-signature','wn')
    a.wait_for_timeout(550)
    assert a.evaluate("latency.requests.filter(x=>x.op==='move').length===2")
    expect(a.locator('#liveMoves')).to_have_text('1. e4 e5')
    assert not errors,errors
    print('PASS preempted refresh, no stale rollback, one move per attempt, echo coalescing and rejected move recovery')
    b.close()
