// Retired legacy guest games. Preserve past results and require the member client.
// This endpoint deliberately makes no reads or writes, including on preflight.
Deno.serve(()=>Response.json(
  {error:"Guest games have ended. Sign in at gmacademy.app to play."},
  {status:410,headers:{"Cache-Control":"no-store"}}
));
