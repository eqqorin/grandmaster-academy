-- URL normalization only. The caller must verify public visibility, release
-- time and the account that published the post before it can be announced.
-- In particular, Facebook reel and video URLs need not contain a Page ID.
create or replace function academy.feed_link138(source_name text, external_url text)
returns text
language plpgsql immutable strict parallel safe security invoker
set search_path = ''
as $feed_link$
declare
  src text collate "C" := source_name;
  url text collate "C";
  part text collate "C";
  sep text := '?';
  post_id text;
begin
  if octet_length(external_url) > 2048 or src not in ('youtube','reddit','tiktok','facebook') then
    return null;
  end if;

  -- Remove only simple share/tracking parameters. Keep all other fields
  -- for the exact route checks below, including duplicate IDs and keys.
  url := split_part(external_url, '?', 1);
  if octet_length(url) <> octet_length(external_url) then
    if length(external_url) = length(url) + 1 then return null; end if;
    foreach part in array string_to_array(substr(external_url, length(url) + 2), '&') loop
      if part !~ '^[a-zA-Z0-9_]+=[a-zA-Z0-9_.~-]+$' then return null; end if;
      if part ~ '^utm_(source|medium|campaign|term|content|name|id)='
         or (src = 'youtube' and part ~ '^(si|feature|t)=')
         or (src = 'reddit' and part ~ '^(context|ref|ref_source)=')
         or (src = 'tiktok' and part ~ '^(_r|_t|sender_device|is_from_webapp|share_link_id)=')
         or (src = 'facebook' and part ~ '^(fbclid|mibextid)=') then
        continue;
      end if;
      url := url || sep || part;
      sep := '&';
    end loop;
  end if;

  -- Rebuild links from trusted constants and captured IDs. No caller-
  -- supplied host, username, title, fragment or tracking text is returned.
  case src
    when 'youtube' then
      post_id := substring(url from '^https://(?:(?:(?:www|m)\.)?youtube\.com/(?:watch\?v=|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})/?$');
      return 'https://www.youtube.com/watch?v=' || post_id;
    when 'reddit' then
      post_id := substring(lower(url) from '^https://(?:(?:www|old)\.)?reddit\.com/r/grandmasteracademy/comments/([a-z0-9]{1,16})(?:/[a-z0-9_-]{1,180})?/?$');
      return 'https://www.reddit.com/r/GrandmasterAcademy/comments/' || post_id || '/';
    when 'tiktok' then
      post_id := substring(url from '^https://(?:www\.)?tiktok\.com/@eqqorin/video/([1-9][0-9]{0,23})/?$');
      return 'https://www.tiktok.com/@eqqorin/video/' || post_id;
    when 'facebook' then
      url := substring(url from '^https://(?:(?:www|m)\.)?facebook\.com/(.+)$');
      post_id := substring(url from '^(?:people/Grandmaster-Academy/)?61597943518795/posts/([1-9][0-9]{0,23}|pfbid[A-Za-z0-9]{1,180})/?$');
      if post_id is null then
        post_id := substring(url from '^(?:permalink|story)\.php\?story_fbid=([1-9][0-9]{0,23}|pfbid[A-Za-z0-9]{1,180})&id=61597943518795$');
      end if;
      if post_id is null then
        post_id := substring(url from '^(?:permalink|story)\.php\?id=61597943518795&story_fbid=([1-9][0-9]{0,23}|pfbid[A-Za-z0-9]{1,180})$');
      end if;
      if post_id is not null then
        return 'https://www.facebook.com/61597943518795/posts/' || post_id;
      end if;
      post_id := substring(url from '^(?:61597943518795/)?reel/([1-9][0-9]{0,23})/?$');
      if post_id is not null then
        return 'https://www.facebook.com/reel/' || post_id || '/';
      end if;
      post_id := substring(url from '^(?:61597943518795/)?videos/([1-9][0-9]{0,23})/?$');
      return 'https://www.facebook.com/61597943518795/videos/' || post_id || '/';
    else
      return null;
  end case;
end;
$feed_link$;
revoke all on function academy.feed_link138(text,text) from public, anon, authenticated;
