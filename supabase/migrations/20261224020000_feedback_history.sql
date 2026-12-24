-- Extend only the already authorized inbox branch. Keep old clients open-only.
do $migration$
declare
  source text := pg_get_functiondef('academy.academy_contact(text,text,text,jsonb)'::regprocedure);
  anchor text := $old$   select coalesce(jsonb_agg(to_jsonb(t) order by created),'[]') into items from (
     select id,created,topic,body,game,reported_white from academy.tickets
     where resolved is null order by created limit 40) t;$old$;
begin
  if strpos(source,anchor)=0 or strpos(source,'join auth.users')=0 then
    raise exception 'Review changed contact function before adding feedback history';
  end if;
  execute replace(source,anchor,$new$   if task='inbox' and topic_in in ('open','resolved','all') then
     -- id is the last displayed ticket. A UUID breaks ties on creation time.
     select coalesce(jsonb_agg(to_jsonb(t) order by created desc,id desc),'[]') into items from (
       select id,created,topic,body,game,reported_white,resolved,reply
       from academy.tickets
       where (topic_in='all' or (resolved is null)=(topic_in='open'))
         and (target is null or (created,id) < (select c.created,c.id from academy.tickets c where c.id=target))
       order by created desc,id desc limit 41
     ) t;
     return jsonb_build_object('items',items - 40,'more',jsonb_array_length(items)>40);
   end if;
$new$ || anchor);
end
$migration$;
