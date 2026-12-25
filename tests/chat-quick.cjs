const fs = require('node:fs');
const code = fs.readFileSync('contact.js','utf8').replace(/^import .*$/gm,'').replace('export function','function');
const chat = fs.readFileSync('member220.html','utf8').match(/<details id="chatBox"[\s\S]*?<\/details>/)[0];
const test = async () => {
  const check = (v,label)=>{if(!v) throw Error(label)};
  const calls=[];
  let state='off', fail=false;
  const match=setupContact(async (_,p)=>{
    if(p.task==='chat_send'){
      calls.push(p);
      if(fail)throw Error('timeout');
    }
    return {state,items:[]};
  });
  const game={id:'test',side:'w',black:'Opponent'};
  const flush=async()=>{await Promise.resolve();await Promise.resolve()};
  match(game);
  await flush();
  const quick=document.querySelector('[aria-label="Quick match messages"]');
  check(quick.hidden,'off');
  state='open';
  el('chatBox').open=true;
  el('chatBox').ontoggle();
  await flush();
  check(!quick.hidden,'open');
  const buttons=[...quick.querySelectorAll('button')];
  check(buttons.length===4,'button count');
  for(const w of [288,Math.min(innerWidth-32,420)]){
    el('chatBox').style.width=w+'px';
    check(quick.scrollWidth<=quick.clientWidth && quick.clientWidth>0 && buttons.every(b=>b.offsetHeight>=44),'layout '+w);
  }
  el('chatText').value='My draft';
  for(const b of buttons){
    b.click();b.click();await flush();
    check(el('chatText').value==='My draft','draft');
  }
  check(calls.map(p=>p.body).join('')==='👍👏🤝Good game','double tap');
  check(calls.every(p=>p.topic==='age13_265' && p.id==='test'),'consent');
  fail=true;buttons[0].click();await flush();
  fail=false;el('chatLog').querySelector('button').click();await flush();
  check(calls[4].nonce===calls[5].nonce,'retry');
  el('chatCompose').requestSubmit();await flush();
  check(calls[6].body==='My draft','typed send');
  const action=name=>[...el('chatActions').children].find(b=>b.textContent===name).click();
  action('Mute');await flush();check(quick.hidden,'mute');
  action('Unmute');await flush();check(!quick.hidden,'unmute');
  match({...game,result:'draw'});check(quick.hidden,'end');
  match(null);check(el('chatBox').hidden,'reset');
};
const html = (`<!DOCTYPE html><meta charset=utf-8><style>${['base122.css','academy122.css','features123.css','workspace269.css'].map(p=>fs.readFileSync(p,'utf8')).join('\n')}</style>${chat}<form id="feedbackForm"></form><button id="refreshTickets"></button><script>
const signedIn=()=>true,onDashboard=()=>{},rpc=async(_,p)=>({muted:p.payload.muted});
${code}
window.runChatTest = ${test};
</script>`);

module.exports = async browser => {
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800},hasTouch:width<600});
    try {
      await page.route('**/*',route=>route.request().url()==='https://academy.invalid/'
        ? route.fulfill({contentType:'text/html',body:html}) : route.abort());
      await page.goto('https://academy.invalid/');
      await page.evaluate(()=>window.runChatTest());
      console.log('PASS match chat reactions, drafts, mute, retry and game end at '+width);
    } finally { await page.close(); }
  }
};
