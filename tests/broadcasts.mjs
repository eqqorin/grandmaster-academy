import assert from "node:assert/strict";
import {parseLink,destinations} from "../broadcasts.js";
for(const [value,platform,channel] of [
 ["https://www.twitch.tv/Chessbrah/","twitch","chessbrah"],
 ["https://kick.com/GMHikaru?clip=false","kick","gmhikaru"],
 ["https://www.youtube.com/live/XtaEnxG2lbg?si=test","youtube","XtaEnxG2lbg"],
 ["https://youtu.be/XtaEnxG2lbg","youtube","XtaEnxG2lbg"],
 ["https://www.youtube.com/watch?v=-1S6va5adWQ","youtube","-1S6va5adWQ"],
 ["https://vimeo.com/123456789","vimeo","123456789"]
]) {
  const row=parseLink(value);
  assert.deepEqual(row,{platform,channel});
  const target = new URL(destinations(row,"gmacademy.app").iframe);
  assert.equal(target.protocol,"https:");
  assert.ok(["0","false"].includes(target.searchParams.get("autoplay")));
  if (platform==="twitch") assert.equal(target.searchParams.get("parent"),"gmacademy.app");
}
for (const invalid of ["https://twitch.tv.example.org/name","https://twitch.tv/u/s","https://youtu.be/abc","https://kick.com/name%2Fx","https://foo@kick.com/name","https://kick.com:400/a","https://www.youtube.com/@abc/live","https://kick.com/login","//kick.com/user","data:text/html,foo","<iframe>","http://twitch.tv/name"])
  assert.equal(parseLink(invalid),null);
assert.equal(destinations({platform:"__proto__",channel:"user"},"test"),null);
console.log("PASS allowlisted player hosts, share links, origin parameter and malformed inputs");
