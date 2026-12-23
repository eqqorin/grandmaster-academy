import {flag,country,node} from "./gallery.js?v=123";
export function summary(d){
  const el=id=>document.getElementById(id);
  const root=el("adminStats"), extra=el("breakdown116")||root;
  root.replaceChildren();
  extra.replaceChildren();
  function group(label,values,target=extra){
    const block=node("section","","statBlock116");
    const grid=node("div","","adminGrid");
    for(const [name,value,code] of values){
      const metric=node("div","","adminMetric");
      const caption=node("span",name);
      if(code)caption.prepend(flag(code));
      metric.append(caption,node("strong",value.toLocaleString()));
      grid.append(metric);
    }
    block.append(node("h3",label),grid);
    target.append(block);
    return block;
  }
  group("Right now",[["Online",d.online],["Signed in",d.members],["Live games",d.playing],["In queue",d.waiting]],root);
  group("Last 24 hours",[["New verified accounts",d.newAccounts],["Accounts synced",d.synced],["Games completed",d.results.today]]);
  group("Community",[["Verified accounts",d.accounts],["Player profiles",d.profiles],["Cloud saves",d.saved]]);
  group("Completed games",[["All games",d.results.total],["Rated",d.results.rated],["Draws",d.results.draws],["Checkmates",d.results.mates],["Timeouts",d.results.timeouts]]);
  const regions=Object.entries(d.regions||{}).sort((a,b)=>b[1]-a[1]).map(([code,n])=>[country(code),n,code]);
  const section=group("Player regions",regions);
  section.append(node("small",regions.length?"Self-reported by players":"No regions shared yet."));
  el("adminStatus").textContent="Updated "+new Date().toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
}
