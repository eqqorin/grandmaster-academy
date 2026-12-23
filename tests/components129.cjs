// For the second loopback server in site97.cjs only. Exercise the real
// boards, engines and local data stores without a user or live backend.
// No test URL, query switch or feature flag is added to the application.
module.exports=function component(file,body){
  if(file==="/landing86.js")return `
    if(location.hostname!=="127.0.0.1" || window.academyLocalProfile!=="guest")
      throw Error("Unexpected component test environment");
    // Keep the account dialog available to the navigation tests.
    document.getElementById("landing86").hidden=true;
    if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js");
    import("./account.js?v=220");
    document.body.classList.remove("visit86");
    document.body.classList.add("guestStudy90");
    if(["sprint","youtube"].includes(new URLSearchParams(location.search).get("go")))
      history.replaceState(null,"","?go=lab");
  `;
  if(file==="/account.js")return body.toString()+`
    if(document.body.classList.contains("guestStudy90")){
      document.getElementById("landing86").remove();
      const status=document.createElement("main");
      status.id="checking220";
      status.append(el("cloudInfo"),el("retry81"));
      document.body.append(status);
      await prepareViews(auth);
      bindMemberControls();
      startAcademy();
    }
  `;
  if(file==="/puzzle/member.js"){
    // Use the current asset version so the worker can serve it offline.
    const src=body.toString().match(/["'](\.\/puzzle\.js(?:\?[^"']+)?)["']/)?.[1];
    if(!src)return 'throw Error("Missing versioned puzzle module in member.js")';
    return `
      if(location.hostname!=="127.0.0.1" || window.academyLocalProfile!=="guest")
        throw Error("Unexpected puzzle test environment");
      await import(${JSON.stringify(src)});
      document.body.hidden=false;
    `;
  }
  return body;
};
