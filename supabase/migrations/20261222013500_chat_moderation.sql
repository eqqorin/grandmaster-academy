-- Screen player chat at its storage boundary, including legacy clients.
-- No additional copies of messages, strikes, automatic bans or outbound AI calls.
-- A support report may quote abuse and must never go through this filter.
create function academy.chat_fold135(body text)
returns text language sql immutable strict parallel safe set search_path = ''
as $fold$
  select lower(regexp_replace(normalize(body, NFKD),
    U&'[\00AD\0300-\036F\061C\180E\200B-\200F\202A-\202E\2060-\206F\FE00-\FE0F\FEFF]', '', 'g'))
$fold$;

create function academy.chat_violation135(body text)
returns text language plpgsql immutable strict parallel safe set search_path = ''
as $screen$
declare
  raw text;
  words text;
  compact text;
  reduced text;
  numbers text;
  folded text;
begin
  if char_length(body)>1600 then return 'size'; end if;
  raw := academy.chat_fold135(body);
  if btrim(regexp_replace(raw,'[[:space:][:cntrl:]]','','g'))='' then return 'empty'; end if;
  -- Keep ordinary numbers and chess notation on a separate path from word matching.
  numbers := translate(raw,'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९','012345678901234567890123456789');
  if numbers ~ '([0-9][[:space:]()+./_-]*){7}' or
     numbers ~ '([0-9]{1,3}[.]){3}[0-9]{1,3}\M' or
     numbers ~ '(\m(zero|one|two|three|four|five|six|seven|eight|nine)\M[ ,.-]*){6}' then
    return 'personal';
  end if;

  -- URLs, email addresses, obfuscated contact exchanges and off-site invitations.
  if raw ~ '\m[[:alnum:]_-]+\.[[:alpha:]]{2,14}(/|[?#]|$)' or raw ~ '(h[ ._-]*t[ ._-]*t[ ._-]*p[sx]?[ :./]|www[ .]|[a-z0-9_+.-]+[ ]*@[ ]*[[:alnum:]_-]+|@[[:alnum:]_]{2,})' or
     raw ~ '([[:alnum:]-]{2,}([.。．]|\[dot\]|\(dot\)| dot )(com|net|org|io|co|app|gg|me|ly|tv|to|xyz|link|ru|us|uk|dev|info|site|online|click|live|vip|top|fun|club|ai|chat|pro|shop|cc|games|in|biz|tk|de|fr|es|edu|gov|ca|br|au|cn|jp|it|eu|id|gl|be|page|one|today|pw|ws|win|icu|cloud|world|space)\M)' or
     raw ~ '\m[a-z0-9._+-]{2,}[ ]+(\[at\]|\(at\)|at)[ ]+(gmail|hotmail|outlook|protonmail|yahoo|icloud)\M' then
    return 'contact';
  end if;

  -- Normalize common lookalikes, leetspeak and deliberate word splitting.
  folded := translate(raw, 'аесорхуіјѕкмтвнαεοικτχρνυıłøđæß', 'aecopxyijskmtbhaeoiktxpvyilodas');
  folded := translate(folded,'01345789@$!|+','oieastbgasilt');
  words := ' '||regexp_replace(translate(raw,'01345789@
  compact := regexp_replace(folded,'[^a-z]','','g');
  reduced := regexp_replace(compact,'([a-z])\1+', '\1','g');

  if compact ~ '(discord|snapchat|whatsapp|telegram|tiktok|instagram|facebook|onlyfans|facetime|omegle|wechat|signalapp|messengerapp|hangouts|whatsap|wahtsapp|roblox|kikme|skypeme|addmeon|dmmeon|messagemeon|offplatform)' or
     words ~ ' (snap|insta|kik|skype|gmail|outlook|hotmail|whatsap|whats app|whats your ig|your ig|send ig|my ig|ig handle|add me on|contact me on|my socials|your socials|text me|call me|private server|invite link|friend code) ' or
     compact ~ '(sendme|giveme|whatsyour|whatismy|tellme|showme|postyour|dropyour|shareyour|cani(get|have)(your|ur)|caniget|sendyour)(snap|ig|socials|contact|phone|mobile|email|number|address|location|school|password|login|photo|pic|selfie|video|name|age|gender|handle)' then
    return 'contact';
  end if;

  if words ~ ' (phone|mobile number|email|e mail|cell number|phone number|address|postcode|zip code|passport|password|passcode|real name|last name|full name|first name|date of birth|birthday|birth date|ssn|social security|school name|login code|reset code|verification code|sign in code|otp|login details|account details|credit card|card number|ip address) ' or
     compact ~ '(howold(are|r)(you|u)|whats(ur|your)age|whatis(ur|your)age|where(doyou|dou|du|areyou|ru)(live|stay|from|located|gotoschool|at)|what(s|is)?(school|city|town|grade|country|state|street|neighborhood)(do|are|r|u|you|is)|which(school|city|town|grade|street)|yourschool|myschoolis|whereisyourhouse|mynumberis|mynameis|tellmeyourname|whatsyourrealname|areyouaminor|areyouakid|areyouaboy|areyouagirl|boyorgirl|wherecanifindyou|whereareyourparents|whenisyourbirthday)' or
     raw ~ '\m(i[ ''’]?m|i am|aged?|im only|i am only|i turn|are you|r u) +[0-9]{1,2}\M|\m[0-9]{1,2} *(years? old|yrs? old|yo|y/o)\M|\m[0-9]{1,5} +[a-z]+( +[a-z]+)? +(street|st|road|avenue|ave|lane|drive|boulevard|blvd|rd)\M' then
    return 'personal';
  end if;
  if compact ~ '(send|share|show|trade|swap|exchange|post|want|need|give|see|take|gimme|lemmeget)(me|us|your|ur|my|a|some|more|private|ofyou|myself|please){0,4}(pics?|photos?|images?|videos?|selfies?|address|number|face|body|location|cam|clothes|code)' or
     compact ~ '(pictureof(you|me)|photoof(you|me)|videocall|turnonyour(camera|cam)|webcam|keep(it|this|ourchat)?(a)?secret|oursecret|donttell(anyone|anybody|your|ur|mom|dad|parents)|tellnoone|hide(this|it)from|delete(our|this|the)(chat|messages)|areyou(home)?alone|homealone|meet(me|up|inperson|irl|outside)|letsmeet|cometomy(place|house|room)|wheredoyouhangout|befriendsinreallife|matureforyourage|wanttodate|bemy(girl|boy)friend|willyoudate(me|you)|undress|takeoffyour|areyousingle|letstalkprivately|movetoprivate|talkoffsite)' or
     raw ~ '(🍆|🍑|🔞|🖕|💦|🍌.{0,4}💦)' then
    return 'unsafe';
  end if;

  if reduced ~ '(sexual|sexchat|wantsex|havesex|sendmea?pic|fcku$|fuku$|stfu|dumbitch|bichyou|urtrash|stupididiot|youarestupid|yourestupid|kilyourself|idiot$|idiots$|loser$|fagots?|shutup|fukof|suckmy|kilurself|fuking|bastard|whatsurage|howoldareyou|telev?gram|snapchat|discord|watsapp|whatsap)' or
     words ~ ' (sex|sexual|sexy|sext|sexting|naked|nudes?|porn|xxx|horny|nsfw|fetish|boobs?|dicks?|pussy|penis|vagina|cock|tits|anal|rape|rapist|molest|pedophile|predator|incest|orgasm|only fans|hentai) ' or
     reduced ~ '(porn|nudes|sendnude|sexting|sexy|naked|blowjob|handjob|dickpic|fuck|fukyou|fukoff|fckyou|fckoff|shithead|bulshit|bitch|bastard|ashole|arsehole|motherfuc|whore|slut|dumbas|jackas|prick|cunt|niger($|s$)|niga($|s$)|fagot|retard|kike|heilhitler|whitesuprem|whitepower)' or
     words ~ ' (wtf|stfu|gtfo|fk u|f u|fu|fck|fuk|shit|shut up|idiot|idiots|dumb|stupid|moron|trash|loser|losers|noob|noobs|garbage|scum|ugly|worthless|useless|pathetic|disgusting|idiotic|dumbass|ass|asshole|bastard|biatch|bich|fag|nazi|racist|retarded|kill yourself|kys|go die|piss off|go away forever|screw you|you suck|you re bad|you are bad|ur bad|u suck|go cry|cry more|uninstall|clown|ez trash) ' or
     reduced ~ '(gokilyourself|kilyourself|kilurself|endyourlife|kysnow|kysloser|gohangyourself|hopeyoudie|godie|kilyou($|now)|kilyourfamily|wishyouweredead|godie|dropdead|hurtyou|ihateyou|findwhereyou|doxyou|youreanidiot|youareanidiot|youaretrash|yousuck|hate(blacks?|whites?|asians?|jews?|muslims?|gays?|trans|women|men|immigrants?))' or
     words ~ ' (kill|hate|ban|deport|death to|gas|attack|exterminate|shoot) (all |the |you |those )?(black people|white people|blacks|whites|asians|jews|muslims|gays|trans people|immigrants|women|men|girls|boys|indians|arabs|christians|gay people) ' or
     words ~ ' (i will|i ll|im gonna|i m going to|gonna|i can|let me|go|should|i want to|i m gonna) (kill|hurt|stab|shoot|beat up|rape|dox|doxx|swat|murder|find|harm) (you|u|your|ur|him|her|them|myself) ' then
    return 'abuse';
  end if;
  if compact ~ '(iam|im|thisis|messagingfrom|official|iworkfor)(the|an|a|grandmasteracademy|academy|gma)?(admin|moderator|modteam|supportteam|staff|owner|founder|eqqorin|eqqo|supportagent)' or
     words ~ ' (free money|gift card|giftcard|cashapp|paypal|venmo|buy now|click here|click my|click this|join my|claim your|win money|free elo|elo boost|boost your rating|sell my account|selling accounts|free coins|crypto|bitcoin|promo code|only today|bet now|casino|send money|send cash|send funds|free followers|limited offer|earn money|use my code|sell you|account recovery|verify your account|confirm your password|give me the code|share the code|i am support|i m a mod) ' or
     raw ~ '(.)\1{10,}|\m([[:alpha:]]{2,})\M([[:space:][:punct:]]+\1\M){4,}' then
    return 'spam';
  end if;
  -- Extra high-confidence phrases for international rooms. No rule set is
  -- exhaustive. Keep reporting and blocking available in every language.
  if raw ~ '(cuantos anos (tienes|tenes)|donde vives|tu (escuela|direccion|numero|telefono)|mandame (una )?(foto|selfie)|no (se lo )?digas a|te voy a matar|vete a la mierda|hijo de puta|que idade|quantos anos|onde voce mora|me manda (uma )?foto|filho da puta|quel age as.tu|tu as quel age|tu habites ou|envoie.moi (une )?photo|je vais te tuer|fils de pute|wie alt bist du|wo wohnst du|schick mir (ein )?foto|ich bringe dich um|halt die fresse|quanti anni hai|dove abiti|mandami una foto|сколько тебе лет|где ты живешь|пришли фото|я тебя убью|иди на хуй|كم عمرك|اين تسكن|ارسل صورتك|你几岁|你幾歲|你多大|你住在哪|发照片|發照片|去死|何歳|どこに住んで|写真を送|몇 살|어디 살아|나이가 어떻게|تلفن|kaç yaşındasın|kac yasındasın|tên thật|bao nhieu tuoi|berapa umur|ilang taon|तुम्हारी उम्र)' or
     raw ~ '\m(puta|puto|mierda|pendejo|idiota|imbecil|cabron|putain|merde|connard|salope|arschloch|hurensohn|scheisse|cazzo|stronzo|porra|сука|блядь|хуй|дебил|идиот)\M' then
    return 'abuse';
  end if;
  return null;
end
$screen$;
,'oieastbgas'), '[^a-z]+', ' ', 'g')||' ';
  compact := regexp_replace(folded,'[^a-z]','','g');
  reduced := regexp_replace(compact,'([a-z])\1+', '\1','g');

  if compact ~ '(discord|snapchat|whatsapp|telegram|tiktok|instagram|facebook|onlyfans|facetime|omegle|wechat|signalapp|messengerapp|hangouts|whatsap|wahtsapp|roblox|kikme|skypeme|addmeon|dmmeon|message me on|offplatform)' or
     words ~ ' (snap|insta|kik|skype|gmail|outlook|hotmail|whatsap|whats app|whats your ig|your ig|send ig|my ig|ig handle|add me on|contact me on|my socials|your socials|text me|call me|private server|invite link|friend code) ' or
     compact ~ '(sendme|giveme|whatsyour|whatismy|tellme|showme|postyour|dropyour|shareyour|cani(get|have)(your|ur)|caniget|sendyour)(snap|ig|socials|contact|phone|mobile|email|number|address|location|school|password|login|photo|pic|selfie|video|name|age|gender|handle)' then
    return 'contact';
  end if;

  if words ~ ' (phone|mobile number|email|e mail|cell number|phone number|address|postcode|zip code|passport|password|passcode|real name|last name|full name|first name|date of birth|birthday|birth date|ssn|social security|school name|login code|reset code|verification code|sign in code|otp|login details|account details|credit card|card number|ip address) ' or
     compact ~ '(howold(are|r)(you|u)|whats(ur|your)age|whatis(ur|your)age|where(doyou|dou|du|areyou|ru)(live|stay|from|located|go(toschool)?|at)|what(s|is)?(school|city|town|grade|country|state|street|neighborhood)(do|are|r|u|you|is)|which(school|city|town|grade|street)|yourschool|myschoolis|whereisyourhouse|mynumberis|mynameis|tellmeyourname|whatsyourrealname|areyouaminor|areyouakid|areyouaboy|areyouagirl|boyorgirl|wherecanifindyou|whereareyourparents|whenisyourbirthday)' or
     raw ~ '\m(i[ ''’]?m|i am|aged?|im only|i am only|i turn|are you|r u) +[0-9]{1,2}\M|\m[0-9]{1,2} *(years? old|yrs? old|yo|y/o)\M|\m[0-9]{1,5} +[a-z]+( +[a-z]+)? +(street|st|road|avenue|ave|lane|drive|boulevard|blvd|rd)\M' then
    return 'personal';
  end if;
  if compact ~ '(send|share|show|trade|swap|exchange|post|want|need|give|see|take|gimme|lemmeget)(me|us|your|ur|my|a|some|more|private|ofyou|myself|please){0,4}(pics?|photos?|images?|videos?|selfies?|address|number|face|body|location|cam|clothes|code)' or
     compact ~ '(pictureof(you|me)|photoof(you|me)|videocall|turnonyour(camera|cam)|webcam|keep(it|this|ourchat)?(a)?secret|oursecret|donttell(anyone|anybody|your|ur|mom|dad|parents)|tellnoone|hide(this|it)from|delete(our|this|the)(chat|messages)|areyou(home)?alone|homealone|meet(me|up|inperson|irl|outside)|letsmeet|cometomy(place|house|room)|wheredoyouhangout|befriendsinreallife|matureforyourage|wanttodate|bemy(girl|boy)friend|date(me|you)|undress|takeoffyour|areyousingle|letstalkprivately|movetoprivate|talkoffsite)' or
     raw ~ '(🍆|🍑|🔞|🖕|💦|🍌.{0,4}💦)' then
    return 'unsafe';
  end if;

  if words ~ ' (sex|sexual|sexy|sext|sexting|naked|nudes?|porn|xxx|horny|nsfw|fetish|boobs?|dicks?|pussy|penis|vagina|cock|tits|anal|rape|rapist|molest|pedophile|predator|incest|orgasm|only fans|hentai) ' or
     reduced ~ '(porn|nudes|sendnude|sexting|sexy|naked|blowjob|handjob|dickpic|fuck|fukyou|fukoff|fckyou|fckoff|shithead|bulshit|bitch|bastard|ashole|arsehole|motherf|whore|slut|dumbas|jackas|prick|cunt|niger|nigga|niga|fagot|retard|kike|heilhitler|whitesuprem|whitepower)' or
     words ~ ' (wtf|stfu|gtfo|fk u|f u|fu|fck|fuk|shit|shut up|idiot|idiots|dumb|stupid|moron|trash|loser|losers|noob|noobs|garbage|scum|ugly|worthless|useless|pathetic|disgusting|idiotic|dumbass|ass|asshole|bastard|biatch|bich|fag|nazi|racist|retarded|kill yourself|kys|die|piss off|go away forever|screw you|you suck|you re bad|you are bad|ur bad|u suck|go cry|cry more|uninstall|clown|ez trash) ' or
     reduced ~ '(gokilyourself|kilyourself|kilurself|endyourlife|kysnow|kysloser|gohangyourself|hopeyoudie|godie|ilkil|wilkil|kilyou|kilur|kilyourfamily|wishyouweredead|godie|dropdead|hurtyou|ihateyou|findwhereyou|doxyou|youreanidiot|youareanidiot|youaretrash|yousuck|hate(blacks?|whites?|asians?|jews?|muslims?|gays?|trans|women|men|immigrants?))' or
     words ~ ' (kill|hate|ban|deport|death to|gas|attack|exterminate|shoot) (all |the |you |those )?(black people|white people|blacks|whites|asians|jews|muslims|gays|trans people|immigrants|women|men|girls|boys|indians|arabs|christians|gay people) ' or
     words ~ ' (i will|i ll|im gonna|i m going to|gonna|i can|let me|go|should|i want to|i m gonna) (kill|hurt|stab|shoot|beat up|rape|dox|doxx|swat|murder|find|harm) (you|u|your|ur|him|her|them|myself) ' then
    return 'abuse';
  end if;
  if compact ~ '(iam|im|thisis|messagingfrom|official|iworkfor)(the|an|a|grandmasteracademy|academy|gma)?(admin|moderator|modteam|supportteam|staff|owner|founder|eqqorin|eqqo|supportagent)' or
     words ~ ' (free money|gift card|giftcard|cashapp|paypal|venmo|buy now|click here|click my|click this|join my|claim your|win money|free elo|elo boost|boost your rating|sell my account|selling accounts|free coins|crypto|bitcoin|promo code|only today|bet now|casino|send money|send cash|send funds|free followers|limited offer|earn money|use my code|sell you|account recovery|verify your account|confirm your password|give me the code|share the code|i am support|i m a mod) ' or
     raw ~ '(.)\1{10,}|\m([[:alpha:]]{2,})\M([[:space:][:punct:]]+\1\M){4,}' then
    return 'spam';
  end if;
  -- Extra high-confidence phrases for international rooms. No rule set is
  -- exhaustive. Keep reporting and blocking available in every language.
  if raw ~ '(cuantos anos (tienes|tenes)|donde vives|tu (escuela|direccion|numero|telefono)|mandame (una )?(foto|selfie)|no (se lo )?digas a|te voy a matar|vete a la mierda|hijo de puta|que idade|quantos anos|onde voce mora|me manda (uma )?foto|filho da puta|quel age as.tu|tu as quel age|tu habites ou|envoie.moi (une )?photo|je vais te tuer|fils de pute|wie alt bist du|wo wohnst du|schick mir (ein )?foto|ich bringe dich um|halt die fresse|quanti anni hai|dove abiti|mandami una foto|сколько тебе лет|где ты живешь|пришли фото|я тебя убью|иди на хуй|كم عمرك|اين تسكن|ارسل صورتك|你几岁|你幾歲|你多大|你住在哪|发照片|發照片|去死|何歳|どこに住んで|写真を送|몇 살|어디 살아|나이가 어떻게|تلفن|kaç yaşındasın|kac yasındasın|tên thật|bao nhieu tuoi|berapa umur|ilang taon|तुम्हारी उम्र)' or
     raw ~ '\m(puta|puto|mierda|pendejo|idiota|imbecil|cabron|putain|merde|connard|salope|arschloch|hurensohn|scheisse|cazzo|stronzo|porra|сука|блядь|хуй|дебил|идиот)\M' then
    return 'abuse';
  end if;
  return null;
end
$screen$;

-- A short, indexed lookback catches repeated sends and fragments without
-- keeping a second transcript. Scoped by recipient, room or match and side.
create index if not exists chat_recent135 on academy.lobby_lines96(author,sent desc);

create function academy.screen_chat135()
returns trigger language plpgsql security definer set search_path = ''
as $screen_trigger$
declare
  actor text;
  prior text[];
  fragment text;
  failure text:=case when tg_table_name='chat_lines' then 'Invalid message' else 'Chat message blocked' end;
  payload_text text;
begin
  if new.body is null then return new; end if; -- tombstone / removal
  if tg_op = 'UPDATE' and new.body is not distinct from old.body then return new; end if;
  if academy.chat_violation135(new.body) is not null then
    raise exception using message=failure,errcode='P0001';
  end if;
  if tg_op <> 'INSERT' or tg_table_name='pin112' then return new; end if;

  if tg_table_name='room_lines113' then
    -- A language message already paid the lobby budget. Check its room's history.
    select author into actor from academy.lobby_lines96 where id=new.id;
    select array(select r.body from academy.lobby_lines96 l join academy.room_lines113 r using(id)
      where l.author=actor and r.room=new.room and l.sent>statement_timestamp()-interval '45 seconds'
      and r.body is not null order by l.sent desc,l.id desc limit 2) into prior;
  else
    case tg_table_name
      when 'lobby_lines96' then actor:=new.author;
      when 'dm112' then actor:=new.sender;
      when 'chat_lines' then
        select case when new.sender_white then g.w else g.b end into actor
        from academy.games g where g.id=new.game;
      else raise exception 'Unknown chat source';
    end case;
    if actor is null then raise exception using message=failure,errcode='P0001'; end if;
    -- Sharing one atomic counter across channels serializes concurrent sends.
    if not academy.consume('chatburst135:'||actor,5,interval '10 seconds') then
      raise exception 'Please try again later';
    end if;
    case tg_table_name
      when 'lobby_lines96' then
        select array(select l.body from academy.lobby_lines96 l where l.author=actor
          and l.sent>statement_timestamp()-interval '45 seconds' and l.body is not null
          order by l.sent desc,l.id desc limit 2) into prior;
      when 'dm112' then
        select array(select d.body from academy.dm112 d where d.sender=actor and d.recipient=new.recipient
          and d.sent>statement_timestamp()-interval '45 seconds' and not d.reported and d.body is not null
          order by d.sent desc,d.id desc limit 2) into prior;
      when 'chat_lines' then
        select array(select c.body from academy.chat_lines c where c.game=new.game
          and c.sender_white=new.sender_white and c.sent>statement_timestamp()-interval '45 seconds'
          and c.body is not null order by c.sent desc,c.nonce desc limit 2) into prior;
    end case;
  end if;

  if cardinality(prior)=2 and academy.chat_fold135(btrim(new.body))=academy.chat_fold135(btrim(prior[1]))
     and academy.chat_fold135(btrim(new.body))=academy.chat_fold135(btrim(prior[2])) then
    raise exception 'Please try again later';
  end if;
  if cardinality(prior)>0 then
    -- Don't re-block a sender for a pre-rollout message. Look for an unsafe
    -- phrase that appears only when this message completes a recent fragment.
    fragment:=concat_ws(' ',right(prior[2],72),right(prior[1],72));
    payload_text:=left(new.body,80);
    if academy.chat_violation135(fragment||' '||payload_text) is not null
       and academy.chat_violation135(fragment) is null
       and academy.chat_violation135(payload_text) is null then
      raise exception using message=failure,errcode='P0001';
    end if;
  end if;
  return new;
end
$screen_trigger$;
revoke all on function academy.chat_fold135(text), academy.chat_violation135(text),
  academy.screen_chat135() from public, anon, authenticated, service_role;

create trigger chat_guard135 before insert or update of body on academy.lobby_lines96
  for each row execute function academy.screen_chat135();
create trigger chat_guard135 before insert or update of body on academy.room_lines113
  for each row execute function academy.screen_chat135();
create trigger chat_guard135 before insert or update of body on academy.pin112
  for each row execute function academy.screen_chat135();
create trigger chat_guard135 before insert or update of body on academy.dm112
  for each row execute function academy.screen_chat135();
create trigger chat_guard135 before insert or update of body on academy.chat_lines
  for each row execute function academy.screen_chat135();
