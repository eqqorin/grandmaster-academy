"""Directory with mock services. No broadcast traffic or playback."""
import os,re
from playwright.sync_api import sync_playwright,expect
rows=[dict(slot=i+1,platform=p,channel=c,label=l) for i,(p,c,l) in enumerate([
    ('twitch','annacramling','Anna Cramling'),('kick','gmhikaru','Hikaru Nakamura'),
    ('youtube','XtaEnxG2lbg','GothamChess')])]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    a=b.new_page(service_workers='block',viewport=dict(width=1366,height=844))
    errors=[];urls=[]
    def mock(r):
        if 'academy_channels?' in r.request.url:
            return r.fulfill(json=rows,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
        if '.supabase.co/' in r.request.url: return r.abort()
        urls.append(r.request.url)
        r.fulfill(body='Local player test',content_type='text/html')
    a.route(re.compile(r"^https://"),mock)
    a.on('pageerror',lambda e:errors.append(str(e)))
    a.set_default_timeout(4000)
    a.goto('http://127.0.0.1:8105/')
    a.click('[data-icon=watch]')
    expect(a.locator('#streamList78 button')).to_have_count(3)
    assert not urls,urls
    for p,host in [('twitch','player.twitch.tv'),('kick','player.kick.com'),('youtube','www.youtube-nocookie.com')]:
        a.click('#streamList78 [data-platform='+p+']')
        frame=a.locator('#screen78 iframe')
        expect(frame).to_have_count(1)
        src=frame.get_attribute('src')
        assert src.startswith('https://'+host+'/'),src
        if p=='twitch':assert 'parent=127.0.0.1' in src
    a.click('#close78')
    a.click('#streams details summary')
    a.fill('#streamUrl78','https://example.org/stream')
    a.click('#playLink78')
    expect(a.locator('#urlNotice78')).to_contain_text('HTTPS')
    expect(a.locator('iframe')).to_have_count(0)
    a.fill('#streamUrl78','https://vimeo.com/1234567')
    a.click('#playLink78')
    assert a.locator('#screen78 iframe').get_attribute('src').startswith('https://player.vimeo.com/')
    a.set_viewport_size(dict(width=390,height=844))
    a.click('#streamList78 [data-platform=twitch]')
    expect(a.locator('#playerStatus78')).to_contain_text('Rotate')
    expect(a.locator('iframe')).to_have_count(0)
    a.set_viewport_size(dict(width=844,height=390))
    expect(a.locator('#screen78 iframe')).to_have_count(1)
    a.click('#streams [data-go=watch]')
    expect(a.locator('iframe')).to_have_count(0)
    assert not errors,errors
    print('PASS on-demand embeds, swap, rejection, rotation and removal on exit')
