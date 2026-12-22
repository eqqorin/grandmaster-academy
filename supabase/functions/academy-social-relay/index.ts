// Supabase Edge Function. No public submission endpoint or URL override.
import postgres from "npm:postgres@3.4.7";
import { deliver, verifyWebhook } from "./discord.mjs";

const atom = "https://www.youtube.com/feeds/videos.xml?channel_id=UCk6eLU5cVu47zjjFteuAOIA";
const reply = (body: Record<string, unknown>,status=200) =>
  Response.json(body,{status,headers:{"cache-control":"no-store"}});

Deno.serve(async (req: Request) => {
  const nonce = req.headers.get("x-feed-ticket") ?? "";
  if (req.method!=="POST" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(nonce))
    return reply({error:"Unauthorized"},401);
  const db = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
    prepare:false,max:1,idle_timeout:4,connect_timeout:6,onnotice:()=>{}
  });
  let authorized=false,stage="connection";
  try {
    const [ticket] = await db`delete from academy_feed.tickets
      where ticket=${nonce}::uuid and expires>now() returning check_only`;
    if (!ticket) return reply({error:"Expired or unknown ticket"},401);
    authorized=true;
    const dryRun=ticket.check_only===true;
    stage="youtube";
    let youtubeOK=false;
    try {
      const res=await fetch(atom,{redirect:"error",signal:AbortSignal.timeout(7000)});
      if (!res.ok || Number(res.headers.get("content-length"))>1048576) throw new Error();
      const xml=await res.text();
      if (xml.length>1048576) throw new Error();
      await db`select academy_feed.youtube(${xml},${dryRun})`;
      youtubeOK=true;
    } catch {
      await db`select academy_feed.record_check('youtube','unavailable',null)`;
    }
    stage="queue";
    const [{need}]=await db`select exists(select from academy_feed.jobs
        where state in ('pending','sending')) as need`;
    let sent=0,held=0,verified=false;
    if (dryRun || need) {
      stage="vault";
      const [hook]=await db`select decrypted_secret as url from vault.decrypted_secrets
        where name='gma_social_discord_138'`;
      stage="verify";
      await verifyWebhook(hook?.url);
      verified=true;
      await db`update academy_feed.config set last_hook_check=now()`;
      if (!dryRun) {
        stage="send";
        // Commit the claim before attempting delivery. If the worker crashes,
        // an expired claim goes to review and is never blindly posted again.
        for (let i=0;i<3;i++) {
          const [row]=await db`select * from academy_feed.claim()`;
          if (!row) break;
          const outcome=await deliver(hook.url,row);
          await db`select academy_feed.finish(${row.url},${outcome.state},
            ${outcome.messageId??null},${outcome.retrySeconds??null}::int)`;
          if (outcome.state!=="posted") {held++;break;}
          sent++;
        }
      }
    }
    const status=held?"held":!youtubeOK?"youtube_unavailable":dryRun?"verified":"ok";
    await db`update academy_feed.config set last_worker=now(),worker_status=${status}`;
    return reply({status,verified,dryRun,youtubeOK,sent,held});
  } catch {
    if (authorized) {
      try { await db`update academy_feed.config set last_worker=now(),worker_status=${"error_"+stage}`; } catch {}
    }
    return reply({error:stage},503);
  } finally { await db.end({timeout:1}).catch(()=>{}); }
});
