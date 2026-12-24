// Shared with the delivery worker. Keep copy generic and never interpolate
// account details, a learner's name, performance, or user-provided links.
const letters = {
  welcome: ['Your first position is ready',
    'Try one position before you look at the answer. What would your opponent play next?', '/?learning=coach'],
  game: ['Bring a game or borrow ours',
    'Paste a finished game or try our sample. Pause at the turning point and choose your move before checking the reply.', '/game-review/'],
  due: ['Can you see it on a new board?',
    'There’s a new position waiting. Take one try before using a hint, then compare your move with the reply.', '/?learning=due'],
  weekly: ['What changed this week?',
    'See what you practiced and choose one goal for next week. Pick something you can try in your next game.', '/?learning=weekly'],
  parent: ['Your monthly summary is ready',
    'Sign in to see last month’s practice and one way to help. Ask the learner to show you a move they can explain.', '/?learning=family']
};
export function campaignCopy(kind) {
  if (typeof kind !== 'string' || !Object.hasOwn(letters,kind)) throw new RangeError('Unknown Academy email');
  const [subject,body,path]=letters[kind];
  return {subject,body,path};
}

const topics = [
  ['start','Getting started','A welcome exercise and a first game review invitation over the first two days.',['welcome','game']],
  ['due','Practice reminders','When a new position is ready for you to try on your own.',['due']],
  ['weekly','Weekly progress','A weekly prompt to look back and choose a goal.',['weekly']],
  ['parent','Family report','A monthly notice when a shared report is available. Student details stay out of email.',['parent']]
];
const destination={welcome:'My Coach',game:'Game Review',due:'New practice position',weekly:'Weekly progress',parent:'Family & coaching'};
const known=new Set(topics.map(t=>t[0]));
const validZone=zone=>{
  if(typeof zone!=='string' || !/^[A-Za-z][A-Za-z0-9_+\-/]{0,79}$/.test(zone))return false;
  try {new Intl.DateTimeFormat('en',{timeZone:zone});return true} catch{return false}
};

export function campaignState265(data){
  if(!data||['eligible','parent','blocked','delivery'].some(k=>typeof data[k]!=='boolean')||
     !Array.isArray(data.topics)||data.topics.some(t=>!known.has(t))||
     (data.zone && !validZone(data.zone)))throw Error('Invalid preferences');
  const canEdit=data.eligible&&!data.blocked;
  const choices=topics.filter(([id])=>id!=='parent'||data.parent);
  const saved=choices.map(t=>t[0]).filter(id=>data.topics.includes(id));
  return {canEdit,choices,saved,zone:data.zone||'',hasConsent:data.topics.length>0,
    live:canEdit&&data.delivery,blocked:data.blocked,delivery:data.delivery,eligible:data.eligible,pending:data.pending===true};
}

function zones(saved) {
  let local='',available=[];
  try {local=Intl.DateTimeFormat().resolvedOptions().timeZone}catch{}
  try {available=Intl.supportedValuesOf('timeZone')}catch{}
  if(!available.length)available=['America/Los_Angeles','America/Denver','America/Chicago','America/New_York',
    'America/Toronto','America/Sao_Paulo','Europe/London','Europe/Paris','Africa/Johannesburg',
    'Asia/Kolkata','Asia/Singapore','Asia/Tokyo','Australia/Sydney','Pacific/Auckland'];
  return [...new Set([saved,local,'UTC',...available].filter(Boolean))];
}

const instances = new WeakMap();
export function mountCampaigns(root,{rpc,current}){
  instances.get(root)?.();
  const doc=root.ownerDocument;
  const win=doc.defaultView;
  const owner=win?.academyLocalProfile;
  let disposed=false, ticket=0, busy=false, dirty=false;
  function add(parent,tag,copy,cls){
    const node=doc.createElement(tag);
    if(copy!=null)node.textContent=copy;
    if(cls)node.className=cls;
    parent.append(node);
    return node;
  }
  const shell=add(root,'details',null,'campaigns265');
  const header=add(shell,'summary');
  add(header,'span','Study emails','mailTitle265');
  add(header,'span','Preferences & previews','mailMeta265');
  const section=add(shell,'div',null,'mailBody265');
  const status=add(section,'div',null,'mailStatus265');
  status.setAttribute('role','status');
  status.setAttribute('aria-atomic','true');
  const panel=add(section,'div');
  const valid=()=>!disposed&&shell.isConnected&&owner===win?.academyLocalProfile&&current();
  const visible=()=>valid()&&shell.open;
  function action(parent,label,handler,cls){
    const b=add(parent,'button',label,cls);
    b.type='button';
    b.onclick=()=>{if(visible()&&!busy)handler()};
    return b;
  }
  function preview(parent,kinds){
    const details=add(parent,'details',null,'mailPreview265');
    add(details,'summary',kinds.length===1?'Preview email':'Preview both emails');
    for(const kind of kinds){
      const {subject,body}=campaignCopy(kind);
      const note=add(details,'div',null,'sample265');
      add(note,'strong',subject);
      add(note,'p',body);
      add(note,'small','Opens '+destination[kind]);
    }
  }
  function draw(state){
    panel.replaceChildren();
    dirty=false;
    add(panel,'p','From Grandmaster Academy · Eqqorin@gmail.com','mailLimit265');
    const notice=copy=>add(panel,'p',copy,'mailNotice265');
    if(!state.eligible){
      notice('Study emails are for adults aged 18 or older with a verified account email. The same approval lets you enter the weekly standings.');
      const group=add(panel,'div',null,'mailEligibility265');
      if(state.pending){
        add(group,'p','Adult eligibility review pending. This request does not subscribe you to email.');
        action(group,'Cancel request',()=>run('cancel',{}));
      }else{
        add(group,'p','Only request if you’re 18 or older. Staff can confirm eligibility from an existing relationship. Never send identity documents.');
        action(group,'Request adult eligibility review',()=>run('request',{}));
      }
    }
    if(state.blocked)notice('Email delivery is blocked for this address. Changing preferences cannot lift the block.');
    if(!state.delivery)notice(state.canEdit?
      'Delivery is paused. No study emails are being sent. You can save your choices now for when delivery starts.':
      'The Academy email sender is currently unavailable.');
    if(state.canEdit){
      add(panel,'p','Choose what you want to receive at your verified account email. In-app reminders are separate.');
      add(panel,'p','At most two study emails in any seven days, between 9 AM and 7 PM in your selected time zone.','mailLimit265');
    }
    const checks=[];
    const field=add(panel,'fieldset');
    add(field,'legend',state.canEdit?'Email topics':'Email previews');
    const grid=add(field,'div',null,'topics265');
    for(const [id,name,description,kinds] of state.choices){
      const card=add(grid,'div',null,'topic265');
      const label=add(card,state.canEdit?'label':'div',null,'choice265');
      if(state.canEdit){
        const input=add(label,'input');
        input.type='checkbox';
        input.value=id;
        input.autocomplete='off';
        input.checked=state.saved.includes(id);
        checks.push(input);
      }
      const title=add(label,'span');
      add(title,'strong',name);
      add(title,'small',description);
      preview(card,kinds);
    }
    let zone,save;
    const selected=()=>checks.filter(box=>box.checked).map(box=>box.value);
    if(state.canEdit){
      const clock=add(panel,'label',null,'zone265');
      add(clock,'span','Time zone');
      zone=add(clock,'select');
      zone.autocomplete='off';
      for(const z of zones(state.zone))add(zone,'option',z.replaceAll('_',' ')).value=z;
      if(state.zone)zone.value=state.zone;
    }
    const controls=add(panel,'div',null,'mailActions265');
    if(state.canEdit){
      save=action(controls,'Save email preferences',()=>{
        const ids=selected();
        if(ids.length&&validZone(zone.value))run('save',{topics:ids,zone:zone.value});
      },'mailSave265');
      save.disabled=true;
      function update(){
        const ids=selected();
        dirty=ids.join('|')!==state.saved.join('|')||zone.value!==state.zone;
        save.disabled=!dirty||!ids.length||!validZone(zone.value);
        status.textContent=!ids.length&&state.hasConsent?'Choose “Turn off all study emails” to unsubscribe from every topic.':
          dirty?'Changes are waiting to be saved.':'';
      }
      for(const input of checks)input.onchange=update;
      zone.onchange=update;
    }
    if(state.hasConsent||state.blocked)action(controls,'Turn off all study emails',()=>run('off',{}),'mailOff265');
    if(state.canEdit&&!state.hasConsent)add(panel,'small','All study emails are off until you select a topic and save.');
    else if(state.hasConsent)add(panel,'small','Turning these off leaves account and security messages unchanged.');
  }

  async function run(op,args={}){
    if(!visible()||busy)return;
    const seq=++ticket;
    busy=true;
    status.textContent={read:'Checking email preferences…',off:'Turning off study emails…',save:'Saving email preferences…',
      request:'Requesting eligibility review…',cancel:'Cancelling the request…'}[op];
    panel.setAttribute('aria-busy','true');
    panel.inert=true;
    try{
      const raw=await rpc(op,args);
      if(seq!==ticket||!visible())return;
      const state=campaignState265(raw);
      if(op==='off'&&state.hasConsent)throw Error('Opt-out not confirmed');
      if(op==='request'&&!state.pending&&!state.eligible)throw Error('Review request not confirmed');
      if(op==='cancel'&&raw.pending!==false)throw Error('Cancellation not confirmed');
      if(op==='save'&&(!state.canEdit||args.topics.some(t=>!state.saved.includes(t))||
        state.saved.length!==args.topics.length))throw Error('Save not confirmed');
      draw(state);
      status.textContent={off:'All study emails are off.',read:'',request:state.pending?'Review requested.':'Eligibility confirmed.',
        cancel:'Your review request was cancelled.',
        save:state.live?'Your email preferences are saved.':'Preferences saved. Delivery is paused.'}[op];
      if(op!=='read')doc.dispatchEvent(new win.Event('campaigns265changed'));
    }catch{
      if(seq!==ticket||!visible())return;
      status.textContent=op==='read'?'Could not load your email preferences.':
        op==='off'?'Could not confirm that emails stopped. Please check again.':'Could not confirm your changes. Reload to check the saved choices.';
      if(op==='read'){
        panel.replaceChildren();
        action(panel,'Retry',()=>run('read'));
      }else if(!panel.querySelector('.mailReload265'))action(panel,'Reload preferences',()=>run('read'),'mailReload265');
    }finally{
      if(seq===ticket){
        busy=false;
        panel.inert=false;
        panel.setAttribute('aria-busy','false');
      }
    }
  }
  function reset(){
    ++ticket;busy=dirty=false;
    panel.replaceChildren();status.textContent='';
    panel.inert=false;panel.removeAttribute('aria-busy');
  }
  function changed(){
    if(!visible()||busy)return;
    if(dirty){
      reset();
      status.textContent='Email settings changed elsewhere. Reload before editing.';
      action(panel,'Reload preferences',()=>run('read'));
    }else run('read');
  }
  function cleanup(){
    disposed=true;
    reset();
    doc.removeEventListener('campaigns265changed',changed);
    win.removeEventListener('identityChanged',cleanup);
    shell.remove();
    if(instances.get(root)===cleanup)instances.delete(root);
  }
  shell.ontoggle=()=>{if(shell.open)run('read');else reset()};
  doc.addEventListener('campaigns265changed',changed);
  win.addEventListener('identityChanged',cleanup);
  instances.set(root,cleanup);
  return cleanup;
}
