import {access} from './account.js?v=220';
import {project,publishable} from './config.js?v=warm1';

// Only imported by the verified admin dashboard. RLS independently checks staff.
export function bindSupportInbox(panel){
  const box=panel.querySelector('#publicInbox291'), list=box.querySelector('div');
  const status=box.querySelector('[role=status]'), more=box.querySelector('button');
  let epoch=0,offset=0;
  function clear(){
    ++epoch;
    offset=0;
    list.replaceChildren();
    status.textContent='';
    more.hidden=true;
  }
  async function load(){
    const current=++epoch;
    const active=()=>current===epoch && panel.isConnected && !panel.hidden && box.open;
    more.hidden=true;
    status.textContent='Loading support messages…';
    try{
      const token=await access();
      if(!token||!active())return;
      const query=new URLSearchParams({select:'category,message,page_url,reply_email,created_at,user_id',
        order:'created_at.desc,id.desc',limit:'21',offset:String(offset)});
      const res=await fetch(project+'/rest/v1/support_tickets?'+query,{cache:'no-store',redirect:'error',
        headers:{apikey:publishable,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
      if(!res.ok)throw Error();
      const rows=await res.json();
      if(!active())return;
      for(const row of rows.slice(0,20)){
        const article=document.createElement('article');
        for(const [name,value] of [['strong',row.category],['p',row.message],['small',
          [new Date(row.created_at).toLocaleString(),row.page_url,row.reply_email||'No reply requested',row.user_id||'Visitor'].join(' · ')]]){
          const element=document.createElement(name);
          element.textContent=value;
          article.append(element);
        }
        list.append(article);
        offset++;
      }
      more.hidden=rows.length<=20;
      status.textContent=offset?offset+' messages shown':'No messages to show.';
    }catch{
      if(active()){status.textContent='Could not load messages. Try again.';more.hidden=false}
    }
  }
  box.ontoggle=()=>{clear();if(box.open)load()};
  more.onclick=load;
  panel.querySelector('#refreshInbox').addEventListener('click',()=>{clear();if(box.open)load()});
  panel.addEventListener('clearDashboard',()=>{box.open=false;clear()});
}
