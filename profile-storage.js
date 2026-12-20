/* Per-tab training profile selection. Launch progress is isolated from beta records. */
(() => {
  const storage = window.localStorage;
  const proto = Storage.prototype;
  const get = proto.getItem, set = proto.setItem, remove = proto.removeItem;
  const keys = new Set(["gm-academy-v1","gm-tactics-v3","gm-daily-plan","gm-catalog-progress","gm-coach-v1","gm-appearance","gm-ui-mode","gm-study","gm-lines","gm-sync-owner","gm-recovery"]);
  const valid = id => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem("gm-auth-tab-v1") || "null"); } catch {}
  const profile = saved?.access_token && valid(saved?.user?.id) ? saved.user.id : "guest";
  const prefix = id => "gm-profile-v81:" + id + ":";
  const perPlayer=/^(gm-(drills66|coach80|practice78|vision78|three-v1|v68|library65|level79):|gm-rush-v1$|gma-daily-mate-v1$)/;
  const map=(self,k)=>self===storage && (keys.has(String(k)) || perPlayer.test(String(k))) ? prefix(profile)+k : k;
  proto.getItem = function(k) { return get.call(this,map(this,k)); };
  proto.setItem = function(k,v) { return set.call(this,map(this,k),v); };
  proto.removeItem = function(k) { return remove.call(this,map(this,k)); };
  Object.defineProperty(window,"academyLocalProfile",{value:profile,writable:false,configurable:false});
})();
