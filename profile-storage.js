/* Per-tab training profile selection. Legacy records are copied, never erased. */
(() => {
  const storage = window.localStorage;
  const proto = Storage.prototype;
  const get = proto.getItem, set = proto.setItem, remove = proto.removeItem;
  const keys = new Set(["gm-academy-v1","gm-tactics-v3","gm-daily-plan","gm-catalog-progress","gm-coach-v1","gm-appearance","gm-ui-mode","gm-study","gm-lines","gm-sync-owner","gm-recovery"]);
  const valid = id => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem("gm-auth-tab-v1") || "null"); } catch {}
  const profile = saved?.access_token && valid(saved?.user?.id) ? saved.user.id : "guest";
  const prefix = id => "gm-profile-v1:" + id + ":";
  const legacyOwner = get.call(storage,"gm-sync-owner");
  const legacy = valid(legacyOwner) ? legacyOwner : "guest";
  const marker = "gm-profile-v1:legacy-copied";
  if (!get.call(storage,marker)) {
    for (const k of keys) {
      const value = get.call(storage,k);
      if (value !== null && get.call(storage,prefix(legacy)+k) === null)
        set.call(storage,prefix(legacy)+k,value);
    }
    set.call(storage,marker,"1");
  }
  const map = (self,k) => self === storage && keys.has(String(k)) ? prefix(profile)+k : k;
  proto.getItem = function(k) { return get.call(this,map(this,k)); };
  proto.setItem = function(k,v) { return set.call(this,map(this,k),v); };
  proto.removeItem = function(k) { return remove.call(this,map(this,k)); };
  Object.defineProperty(window,"academyLocalProfile",{value:profile,writable:false,configurable:false});
})();
