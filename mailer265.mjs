// Edge worker implementation. There are deliberately no implicit clients,
// environment fallbacks, timers or background sends when imported.
import { timingSafeEqual } from 'node:crypto';
import { campaignCopy } from './campaigns265.mjs';

const origin='https://gmacademy.app';
const oauth='https://oauth2.googleapis.com/token';
const identity='https://openidconnect.googleapis.com/v1/userinfo';
const gmail='https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const bytes=new TextEncoder();
const present=s=>typeof s==='string'&&s.length>0&&s.length<=8192&&!/\s/.test(s);
const same=(a,b)=>a.byteLength===b.byteLength&&timingSafeEqual(a,b);
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s);
const response=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});

function mailbox(value){
  if(typeof value!=='string'||value.length>254||/[^\x21-\x7e]/.test(value))return false;
  const [local,domain,extra]=value.split('@');
  if(!local||local.length>64||!domain||extra!==undefined)return false;
  if(local.split('.').some(part=>!/^[a-zA-Z0-9!#$%&'*+\/=?^_`{|}~-]+$/.test(part)))return false;
  return domain.includes('.')&&domain.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
}
function b64(s){return btoa(String.fromCharCode(...bytes.encode(s)))}

export function rawMail265({recipient,kind,token},sender){
  if(!mailbox(sender)||!mailbox(recipient)||!uuid(token))
    throw Error('Invalid mail envelope');
  const {subject,body,path}=campaignCopy(kind);
  if(!/^[\x20-\x7e]{1,68}$/.test(subject)||!/^\/(?:game-review\/|\?learning=(?:coach|due|weekly|family))$/.test(path))
    throw Error('Invalid template');
  const text=[body,'',origin+path,'','GM Academy','You chose to receive study emails.',
    'Turn off all study emails:',origin+'/email-preferences/#'+token,''].join('\r\n');
  const lines=b64(text).match(/.{1,76}/g);
  const mime=['From: GM Academy <'+sender+'>','To: <'+recipient+'>','Subject: '+subject,
    'Date: '+new Date().toUTCString().replace(/GMT$/,'+0000'),'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',...lines,''].join('\r\n');
  return b64(mime).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

const options=()=>({credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
async function checked(fetcher,url,init){
  const res=await fetcher(url,{...options(),...init});
  if(!res.ok)throw Error('Upstream unavailable');
  return res.json();
}
async function senderToken(fetcher,client_id,client_secret,refresh_token,sender){
  const data=await checked(fetcher,oauth,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'}).toString()});
  if(!present(data?.access_token)||data.token_type!=='Bearer')throw Error('Sender unavailable');
  const bearer='Bearer '+data.access_token;
  const account=await checked(fetcher,identity,{method:'GET',headers:{Authorization:bearer}});
  if(account?.email_verified!==true||typeof account.email!=='string'||account.email.toLowerCase()!==sender.toLowerCase())
    throw Error('Sender unavailable');
  return bearer;
}

// This can only detect explicit recipient failures returned synchronously by
// Gmail. API acceptance is not proof of inbox delivery. Later delivery status
// notifications require a separate suppression process before enabling mail.
async function dispatch(fetcher,authorization,raw){
  try{
    const result=await fetcher(gmail,{...options(),method:'POST',headers:{
      Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({raw})});
    const payload=await result.json().catch(()=>null);
    if(result.status===200&&present(payload?.id))return 'sent';
    if(result.status===400){
      const err=payload?.error;
      const invalid=Array.isArray(err?.errors)&&err.errors.some(x=>['invalidRecipient','recipientNotFound'].includes(x?.reason));
      const permanent=typeof err?.message==='string'&&
        /(?:\b5\.1\.1\b|\binvalid recipient address\b|\brecipient address (?:not found|does not exist)\b)/i.test(err.message);
      if(invalid||permanent)return 'blocked';
    }
    if([400,401,403,404,413,429].includes(result.status))return 'failed';
    return 'unknown';
  }catch{return 'unknown'}
}

export async function mailJob265(req,env,fetcher){
  // Deployment must also enforce verify_jwt=true at the Supabase gateway.
  // Never reuse request headers or caller-supplied data in provider requests.
  try{
    if(req.method!=='POST')return response(405);
    const job=env('GMA_MAIL_JOB_TOKEN');
    const auth=req.headers.get('authorization')||'';
    const key=req.headers.get('x-mail-job')||'';
    if(!present(job)||job.length<32||!/^Bearer \S+$/i.test(auth)||auth===key||
       !same(bytes.encode(key),bytes.encode('Bearer '+job)))return response(403);
    if(env('GMA_MAIL_ARMED')!=='yes')return response(503);
    const sender=env('GMA_MAIL_SENDER');
    if(!mailbox(sender))return response(503);
    const base=env('SUPABASE_URL'),role=env('SUPABASE_SERVICE_ROLE_KEY');
    const id=env('GMA_MAIL_CLIENT_ID'),secret=env('GMA_MAIL_CLIENT_SECRET'),refresh=env('GMA_MAIL_REFRESH_TOKEN');
    if(typeof base!=='string'||!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(base)||
       ![role,id,secret,refresh].every(present)||new Set([job,role,id,secret,refresh]).size!==5)return response(503);
    const endpoint=new URL('/rest/v1/rpc/academy_mail_worker265',base).href;
    const rpc=(op,args)=>checked(fetcher,endpoint,{method:'POST',
      headers:{apikey:role,Authorization:'Bearer '+role,'Content-Type':'application/json'},body:JSON.stringify({op,args})});
    // No job is claimed if OAuth or sender verification is unavailable.
    const bearer=await senderToken(fetcher,id,secret,refresh,sender);
    const claim=await rpc('take',{});
    if(claim===null)return response(204);
    if(!uuid(claim?.id))return response(503);
    const jobId=claim.id;
    const message=await rpc('confirm',{id:jobId});
    if(message===null)return response(204);
    let state='failed';
    if(message?.id===jobId){
      try{
        const raw=rawMail265(message,sender);
        state=await dispatch(fetcher,bearer,raw);
      }catch{/* Invalid data never reaches the provider. */}
    }
    // The SQL confirm step must reserve a terminal unknown outcome first.
    // A lost finish acknowledgment never authorizes another provider call.
    const done=await rpc('finish',{id:jobId,state});
    return response(done?.ok===true?204:503);
  }catch{return response(503)}
}
