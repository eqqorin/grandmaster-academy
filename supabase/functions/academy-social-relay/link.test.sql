-- Run after link.sql in a disposable database with the Academy schema and
-- the anon and authenticated roles. No network or real post data required.
do $test_links$
declare
  t record;
  got text;
  fn regprocedure := 'academy.feed_link138(text,text)'::regprocedure;
  yt constant text := 'https://www.youtube.com/watch?v=ab_CD-01234';
  rd constant text := 'https://www.reddit.com/r/GrandmasterAcademy/comments/1abc9/';
  tt constant text := 'https://www.tiktok.com/@eqqorin/video/7451234567890123456';
  fb constant text := 'https://www.facebook.com/61597943518795/posts/';
begin
  if not exists (
    select from pg_proc where oid = fn and provolatile = 'i'
      and proisstrict and not prosecdef and proconfig @> array['search_path=""']
  ) or has_function_privilege('anon', fn, 'execute')
    or has_function_privilege('authenticated', fn, 'execute') then
    raise exception 'Unexpected feed_link138 attributes or access';
  end if;

  for t in select * from (values
    ('youtube', yt, yt),
    ('youtube', 'https://youtube.com/watch?si=a&v=ab_CD-01234&feature=share', yt),
    ('youtube', 'https://m.youtube.com/shorts/ab_CD-01234/?si=abc123', yt),
    ('youtube', 'https://youtu.be/ab_CD-01234?t=13', yt),
    ('reddit', rd, rd),
    ('reddit', 'https://reddit.com/r/grandmasteracademy/comments/1ABC9', rd),
    ('reddit', rd || 'what_move_2/?utm_source=share&utm_medium=web', rd),
    ('reddit', 'https://old.reddit.com/r/GrandmasterAcademy/comments/1abc9/test', rd),
    ('tiktok', tt || '/?_r=1&_t=z9&sender_device=pc', tt),
    ('facebook', fb || '7654/?fbclid=z', fb || '7654'),
    ('facebook', 'https://www.facebook.com/people/Grandmaster-Academy/61597943518795/posts/pfbidA9b', fb || 'pfbidA9b'),
    ('facebook', 'https://m.facebook.com/permalink.php?story_fbid=7654&id=61597943518795', fb || '7654'),
    ('facebook', 'https://facebook.com/story.php?id=61597943518795&story_fbid=pfbidA9b&mibextid=Za7', fb || 'pfbidA9b'),
    ('facebook', 'https://www.facebook.com/reel/1099', 'https://www.facebook.com/reel/1099/'),
    ('facebook', 'https://www.facebook.com/videos/1099/', 'https://www.facebook.com/61597943518795/videos/1099/'),
    ('facebook', 'https://facebook.com/61597943518795/videos/1099', 'https://www.facebook.com/61597943518795/videos/1099/')
  ) a(src, input_url, expected) loop
    got := academy.feed_link138(t.src,t.input_url);
    if got is distinct from t.expected or academy.feed_link138(t.src,got) is distinct from got then
      raise exception 'Unexpected canonical URL for % / %: %', t.src, t.input_url, got;
    end if;
  end loop;

  for t in select * from (values
    (null, yt), ('youtube', null), ('YouTube', yt), ('x', 'https://x.com/example/status/123'),
    ('reddit', yt), ('youtube', ''), ('youtube', ' ' || yt), ('youtube', yt || chr(10)),
    ('youtube', replace(yt,'https:', 'http:')),
    ('youtube', replace(yt,'www.youtube.com', 'www.youtube.com.invalid')),
    ('youtube', replace(yt,'www.youtube.com', 'www.youtube.com@other.invalid')),
    ('youtube', replace(yt,'www.youtube.com', 'user:password@www.youtube.com')),
    ('youtube', replace(yt,'www.youtube.com', 'studio.youtube.com')),
    ('youtube', replace(yt,'www.youtube.com', 'www.youtube.com:443')),
    ('youtube', 'https://youtu.be/too-short'), ('youtube', yt || 'x'), ('youtube', yt || '/edit'),
    ('youtube', yt || '&v=zyxwvutsrqp'), ('youtube', yt || '&list=example'), ('youtube', yt || '#private'),
    ('youtube', yt || '&si=abc?next'), ('youtube', yt || '&si=abc%26x'), ('youtube', yt || '&'),
    ('youtube', yt || '&si=' || repeat('a',2048)),
    ('reddit', replace(rd,'GrandmasterAcademy','Other')), ('reddit', rd || 'title/commentid/'),
    ('reddit', rd || '../'), ('reddit', rd || '%2f'), ('reddit', rd || 'slug?redirect=abc'),
    ('reddit', 'https://www.reddit.com/mod/GrandmasterAcademy/scheduledposts'),
    ('tiktok', replace(tt,'@eqqorin','@eqqorin_alt')), ('tiktok', tt || '/private'),
    ('tiktok', 'https://www.tiktok.com/tiktokstudio/content'),
    ('tiktok', 'https://www.tiktok.com/@eqqorin/video/-123'),
    ('facebook', replace(fb,'61597943518795','112233') || '7654'),
    ('facebook', fb || 'pfbid'), ('facebook', fb || '7654/comments/123'), ('facebook', fb || '7654?'),
    ('facebook', 'https://www.facebook.com/story.php?story_fbid=7654&id=1'),
    ('facebook', 'https://www.facebook.com/story.php?story_fbid=7654&id=61597943518795&id=1'),
    ('facebook', 'https://www.facebook.com/permalink.php?story_fbid=7654'),
    ('facebook', 'https://www.facebook.com/112233/videos/1099/'),
    ('facebook', 'https://www.facebook.com/reel/1099/edit'),
    ('facebook', 'https://www.facebook.com/videos/1099/other'),
    ('facebook', 'https://www.facebook.com/videos/1099?preview=1')
  ) a(src, input_url) loop
    if academy.feed_link138(t.src,t.input_url) is not null then
      raise exception 'Accepted unsupported URL for % / %', t.src, t.input_url;
    end if;
  end loop;
end;
$test_links$;
