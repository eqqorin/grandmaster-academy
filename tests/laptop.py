"""Exercise real pointer capture and chess.js with an isolated match transport."""
import os, statistics
from member_fixture import member_open,member_reload
from playwright.sync_api import sync_playwright,expect
base=os.getenv('INPUT_URL','http://127.0.0.1:8105/')
errors=[]
timing=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(viewport=dict(width=1366,height=768),has_touch=True,service_workers="block")
    a.set_default_timeout(7000)
    a.route('https://*.supabase.co/**', lambda r:r.abort())
    a.on("pageerror",lambda e:errors.append(str(e)))
    a.add_init_script("""
    window.WebSocket=class {readyState=1;close(){}};
    const original=window.fetch;
    window.test={sent:[],room:{version:0,id:"cb3d3f95-304c-425a-862e-fd0f30c9474b",side:"w",seconds:180,inc:0,moves:[],
        white:"White",black:"Black",white_ms:180000,black_ms:180000,waiting:false,result:null}};
    window.fetch=async(url,opts={})=>{
      if(!String(url).includes("academy-public"))return original(url,opts);
      const body=JSON.parse(opts.body);
      if(body.op==="lobby")return Response.json({active:test.room.id});
      if(body.op==="move"){
        test.sent.push(body.move);
        await new Promise(resolve=>setTimeout(resolve,test.wait||80));
        if(test.reject)return Response.json({error:"Stale game"},{status:400});
        test.room.moves.push(body.move); test.room.version++;
      }
      return Response.json(test.room);
    };
    document.addEventListener("pointerup",()=>{test.up=performance.now()},true);
    """)
    member_open(a,base+'?go=online',timeout=60000)
    expect(a.locator('#liveBoard .piece-custom')).to_have_count(32)
    a.evaluate("""()=>{new MutationObserver(()=>{
      if(test.up && !test.delay && document.querySelector('#liveBoard .last'))
         test.delay=performance.now()-test.up;
    }).observe(liveBoard,{subtree:true,attributes:true,childList:true})}""")
    def square(s):return a.locator('#liveBoard [data-square="'+s+'"]')
    def center(s):
        r=square(s).bounding_box()
        return (r['x']+r['width']/2,r['y']+r['height']/2)
    def setup(line='',side='w',style='vector'):
        a.evaluate("""([line,side,style])=>{
          test.sent=[];test.reject=false;test.wait=80;
          Object.assign(test.room,{moves:line?line.split(" "):[],side,id:crypto.randomUUID(),version:test.room.version+1});
          pieceChoice.value=style;pieceChoice.dispatchEvent(new Event('change'));reconnect.click()
        }""",[line,side,style])
        expect(a.locator('#liveBoard')).to_have_attribute('data-orientation',str(side=='b').lower())
        expect(a.locator('#liveBoard .piece-custom').first).to_be_visible()
        a.evaluate('()=>{test.delay=null;test.up=null}')
    def drag(start,finish,steps=3):
        a.mouse.move(*center(start));a.mouse.down()
        a.mouse.move(*center(finish),steps=steps);a.mouse.up()
    def sent():return a.evaluate("test.sent")
    def submitted(move):
        a.wait_for_timeout(155)
        assert sent()==[move],sent()
        expect(a.locator('#liveBoard [data-lifted],#liveBoard [data-drop]')).to_have_count(0)
        assert not a.locator('#liveBoard').get_attribute('data-dragging')
    def clean():
        assert sent()==[],sent()
        expect(a.locator('#liveBoard [data-lifted],#liveBoard [data-drop]')).to_have_count(0)
        assert a.evaluate('!liveBoard.hasAttribute("data-dragging")')
    for width,height,style in [(1366,768,'vector'),(1280,720,'royal3d'),(1536,864,'royalStaunton'),(1440,900,'vector2'),(1920,1080,'classic'),(1366,768,'letters'),(1280,800,'etched'),(1440,900,'sculpt93')]:
        a.set_viewport_size(dict(width=width,height=height))
        setup(style=style)
        x,y=center('e2');dx,dy=center('e4')
        a.mouse.move(x,y);a.mouse.down()
        assert 'selected' in square('e2').get_attribute('class')
        assert a.locator('#liveBoard .legal').count()==2
        a.mouse.move(dx,dy,steps=4)
        assert not sent()
        expect(square('e4')).to_have_attribute('data-drop','')
        r=square('e2').locator('.piece-custom').bounding_box()
        assert abs(r['x']+r['width']/2-dx)<1 and abs(r['y']+r['height']/2-dy)<1,(style,r,dx,dy)
        if os.getenv("SHOTS") and style=='vector':a.screenshot(path='/tmp/laptop-hold.png')
        a.mouse.up()
        expect(square('e4')).to_have_attribute('data-piece-signature','wp')
        submitted('e2e4')
        timing.append(round(a.evaluate('test.delay'),2))
    print("PASS mouse-down highlights, dragged piece follows cursor, 8 piece styles and one submission per drop",timing,flush=True)
    setup()
    for method in ['offboard','illegal','escape','blur','cancel','capture','friendly']:
        a.mouse.move(*center('d2'));a.mouse.down();a.mouse.move(*center('d4'))
        if method=='offboard':a.mouse.move(10,10)
        if method=='illegal':a.mouse.move(*center('d5'))
        if method=='friendly':a.mouse.move(*center('c2'))
        if method=='escape':a.keyboard.press("Escape")
        if method=='blur':a.evaluate("window.dispatchEvent(new Event('blur'))")
        if method=='cancel':a.evaluate("liveBoard.dispatchEvent(new PointerEvent('pointercancel',{pointerId:1}))")
        if method=='capture':a.evaluate("liveBoard.releasePointerCapture(1)");a.mouse.move(*center("d4"))
        a.mouse.up()
        clean()
        expect(square('d2')).to_have_attribute('data-piece-signature','wp')
    # Tiny movements across an edge still count as a click on the original square.
    r=square('e2').bounding_box()
    x=r['x']+r['width']-1
    y=r['y']+r['height']/2
    a.mouse.move(x,y);a.mouse.down();a.mouse.move(x+2,y);a.mouse.up()
    assert 'selected' in square('e2').get_attribute('class')
    a.mouse.click(*center('e4'));submitted('e2e4')
    setup()
    square('g1').focus()
    a.keyboard.press('Enter')
    square('f3').focus()
    a.keyboard.press('Space')
    submitted('g1f3')
    print('PASS cancellations, edge jitter, two-click moves and keyboard activation',flush=True)
    setup('e2e4','b')
    drag('c7','c5',1);submitted('c7c5')
    setup('e2e4 d7d5')
    drag('e4','d5',1);submitted('e4d5')
    setup('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6')
    drag('e1','g1',1);submitted('e1g1')
    expect(square('f1')).to_have_attribute('data-piece-signature','wr')
    setup('a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2')
    drag('b7','a8')
    assert not sent()
    expect(a.locator('#upgrade button')).to_have_count(4)
    a.click('#upgrade button:text-is("knight")')
    submitted('b7a8n')
    print('PASS fast flicks, Black orientation, capture, castling and underpromotion',flush=True)
    def reply(move):
        a.evaluate('m=>{test.room.moves.push(m);test.room.version++;reconnect.click()}',move)
    # Black can queue Qxd5 before White takes the d5 pawn. A quiet
    # alternative must leave the queen on d8 with no outbound move.
    for move in ['e4d5','g1f3']:
        setup('e2e4 d7d5','b')
        drag('d8','d5',1)
        expect(a.locator('#liveBoard .preSquare')).to_have_count(2)
        assert not sent()
        reply(move)
        if move=='e4d5':
            submitted('d8d5')
        else:
            expect(a.locator('#gameStatus')).to_contain_text('Your move')
            expect(a.locator('#liveBoard .preSquare')).to_have_count(0)
            clean()
    print("PASS anticipated recapture and cancellation on quiet reply",flush=True)
    setup('e2e4')
    drag('g1','f3')
    assert not sent()
    expect(a.locator('#liveBoard .preSquare')).to_have_count(2)
    reply('e7e5');submitted('g1f3')
    setup('e2e4')
    a.mouse.move(*center('g1'));a.mouse.down();a.mouse.move(*center('f3'))
    reply('e7e5')
    expect(a.locator('#gameStatus')).to_contain_text('Your move')
    a.mouse.up();submitted('g1f3')
    setup('e2e4')
    a.mouse.click(*center('g1'));reply('c7c5')
    expect(a.locator('#gameStatus')).to_contain_text('Your move')
    a.mouse.click(*center('f3'));submitted('g1f3')
    setup('e2e4 d7d5 b1c3')
    a.mouse.move(*center('e4'));a.mouse.down();a.mouse.move(*center('e5'))
    reply('d5e4')
    expect(square('e4')).to_have_attribute('data-piece-signature','bp')
    a.mouse.up();clean()
    print('PASS premove, drag and clicks spanning turn change, captured source cancellation',flush=True)
    setup()
    a.evaluate('test.reject=true')
    drag('e2','e4')
    submitted('e2e4')
    expect(square('e2')).to_have_attribute('data-piece-signature','wp')
    setup()
    a.set_viewport_size(dict(width=390,height=844))
    touch=a.context.new_cdp_session(a)
    def finger(event,sq=None):
        touch.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=[dict(zip(['x','y'],center(sq)))] if sq else []))
    finger('touchStart','g1');finger('touchMove','f3');finger('touchEnd')
    submitted('g1f3')
    setup()
    square('e2').tap();square('e4').tap();submitted('e2e4')
    assert not errors,errors
    print('PASS rejected move recovery, touch drag and tap-tap, median drop-to-DOM',statistics.median(timing),'ms',flush=True)
    b.close()
