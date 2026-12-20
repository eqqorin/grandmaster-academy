// Only validated provider identifiers cross into frame URLs. Never pass through
// iframe HTML, URL parameters, private share tokens or arbitrary hostnames.
const formats = {
  twitch:/^[a-z0-9_]{1,25}$/,
  kick:/^[a-z0-9_-]{1,40}$/,
  youtube:/^[A-Za-z0-9_-]{11}$/,
  vimeo:/^[0-9]{5,12}$/,
};
export const names = {twitch:"Twitch", kick:"Kick", youtube:"YouTube", vimeo:"Vimeo"};
function valid(platform, channel) {
  return Object.hasOwn(formats,platform) && typeof channel === "string" && formats[platform].test(channel);
}
export function parseLink(value) {
  let url;
  try {url = new URL(value.trim());} catch {return null;}
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./,"");
  const [first, second, ...extra] = url.pathname.slice(1).replace(/\/$/,"").split("/");
  if (extra.length || !first) return null;
  let platform, channel;
  if (["twitch.tv","m.twitch.tv","kick.com"].includes(host) && !second) {
    platform = host==="kick.com" ? "kick" : "twitch";
    channel = first.toLowerCase();
    if (["videos","directory","search","settings","downloads","login","signup","categories"].includes(channel)) return null;
  } else if (["youtube.com","m.youtube.com","youtu.be"].includes(host)) {
    platform = "youtube";
    if (host==="youtu.be" && !second) channel=first;
    else if (first==="watch" && !second) channel=url.searchParams.get("v");
    else if (["live","embed","shorts"].includes(first)) channel=second;
  } else if (host==="vimeo.com" && !second) {
    platform = "vimeo"; channel=first;
  }
  return valid(platform,channel) ? {platform,channel} : null;
}
export function destinations({platform,channel}, host) {
  if (!valid(platform,channel)) return null;
  switch (platform) {
    case "twitch": return {
      iframe:"https://player.twitch.tv/?channel="+channel+"&parent="+encodeURIComponent(host)+"&autoplay=false",
      link:"https://www.twitch.tv/"+channel,
    };
    case "kick": return {iframe:"https://player.kick.com/"+channel+"?autoplay=false",link:"https://kick.com/"+channel};
    case "youtube": return {iframe:"https://www.youtube-nocookie.com/embed/"+channel+"?playsinline=1&autoplay=0",link:"https://www.youtube.com/watch?v="+channel};
    case "vimeo": return {iframe:"https://player.vimeo.com/video/"+channel+"?autoplay=0&dnt=1",link:"https://vimeo.com/"+channel};
  }
}
