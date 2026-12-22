// Only use known Web Push providers. Do not allow redirects, userinfo, custom
// ports, or a notification payload that tells this process where to connect.
const provider=/^https:\/\/(fcm\.googleapis\.com\/(wp|fcm)\/|updates\.push\.services\.mozilla\.com\/wpush\/|([a-z0-9-]+\.)*push\.apple\.com\/|([a-z0-9-]+\.)+notify\.windows\.com\/)[a-zA-Z0-9?&=_+%:./~-]+$/;
const copy={
  search:["Looking for a game?","A player is searching for an opponent."],
  challenge:["You’ve been challenged","Open the invitation to see the clock and join."],
  match:["Opponent found","Your game is ready. Tap to open the board."],
  turn:["Your move","It’s your turn in a daily game."],
  dm:["New message","Open your Academy inbox to read it."],
  friend:["New friend request","Visit Friends to see who added you."],
  support:["Support update","Open My requests to see the update."],
  founder:["Founder’s Challenge","The next session is coming up. See the schedule and join."],
  youtube:["YouTube Challenges","Today’s puzzles are live. You have 30 seconds per puzzle."],
  chest:["Your Mystery Chest is ready","Open your daily reward."],
  streak:["Keep your streak alive","Sign in before midnight Pacific to keep your streak."],
  overtaken:["Weekly Cup update","Someone moved ahead of you. Check the standings."],
  report:["Your weekly report is ready","Review last week’s games and see what to practice."],
  registration:["New player registered","Open the admin dashboard to see registrations."],
  application:["New beta application","Open the beta dashboard to review it."],
  test:["Playtest completed","Open the beta dashboard to review feedback."],
  ticket:["New ticket or report","Open the admin inbox to review it."]
};

export function prepare(push,keys,item){
  const {id,device,kind,expires,endpoint}=item;
  const ref=["challenge","match","turn","dm"].includes(kind)?item.ref:"";
  const ttl=Math.floor((expires-Date.now())/1000);
  if(!provider.test(endpoint)||!Number.isSafeInteger(ttl)||ttl<1)throw Error("invalid");
  const [title,body]=kind==="announcement"?[item.title,item.body]:copy[kind];
  if(!title||!body)throw Error("missing text");
  const tag=["match","turn","challenge"].includes(kind)?ref:kind==="announcement"?id:kind;
  const data=JSON.stringify({id,device,kind,ref,title,body,tag,expires});
  return push.generateRequestDetails({endpoint,keys:item.keys},data,{
    vapidDetails:{subject:"https://gmacademy.app",publicKey:keys.publicKey,privateKey:keys.privateKey},
    TTL:Math.min(ttl,86400),urgency:["challenge","match"].includes(kind)?"high":"normal",
    contentEncoding:"aes128gcm"
  });
}

// Exercises key generation, encryption and request signing without a network
// connection. A bootstrap failure cannot enqueue a notification or save a key.
function selfCheck(push,keys){
  const recipient=push.generateVAPIDKeys();
  const details=prepare(push,keys,{
    endpoint:"https://web.push.apple.com/synthetic",kind:"dm",expires:Date.now()+60000,
    keys:{p256dh:recipient.publicKey,auth:"AAAAAAAAAAAAAAAAAAAAAA"}
  });
  if(!details.headers.Authorization||!details.body?.length)throw Error("signing");
}

async function deliver(push,keys,item,send){
  const result={id:item.id,attempt:item.attempt,status:400};
  let request;
  try{request=prepare(push,keys,item)}catch{return result}
  try{
    const response=await send(request.endpoint,{
      method:"POST",redirect:"error",headers:request.headers,body:request.body,
      signal:AbortSignal.timeout(4500)
    });
    result.status=response.status;
    await response.body?.cancel().catch(()=>{});
  }catch{result.status=0}
  return result;
}

export async function handle(req,push,rpc,send=fetch){
  const token=req.headers.get("x-academy-wake");
  if(req.method!=="POST"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token))
    return new Response(null,{status:403});
  try{
    // The database atomically consumes the short-lived credential. Callers
    // cannot pass message text, recipients, topics or a destination URL.
    const batch=await rpc("claim",{token});
    if(batch.denied)return new Response(null,{status:403});
    if(batch.setup){
      const keys=push.generateVAPIDKeys();
      selfCheck(push,keys);
      await rpc("initialize",keys);
      return Response.json({ready:true});
    }
    if(!batch.items.length)selfCheck(push,batch);
    const results=[];
    for(let i=0;i<batch.items.length;i+=6){
      const group=batch.items.slice(i,i+6);
      results.push(...await Promise.all(group.map(item=>deliver(push,batch,item,send))));
    }
    await rpc("finish",{results});
    return Response.json({processed:results.length});
  }catch{
    // No credentials, subscription identifiers or provider responses in logs.
    return new Response(null,{status:503});
  }
}
