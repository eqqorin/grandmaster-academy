-- File listing uses the caller's existing storage.objects RLS policies.
create function public.academy_files247(bucket text, after_name text default '')
returns table(path text, bytes bigint, added timestamptz, mine boolean)
language sql stable security invoker set search_path='' as $$
 select o.name, (o.metadata->>'size')::bigint, o.created_at,
   split_part(o.name,'/',1)=(select auth.uid())::text
 from storage.objects o
 where bucket in ('lessons','puzzles','student-uploads','coach-materials')
   and o.bucket_id=bucket and o.name>after_name and o.archived_at is null
   and not coalesce(o.is_delete_marker,false)
 order by o.name limit 21
$$;
revoke all on function public.academy_files247(text,text) from public,anon;
grant execute on function public.academy_files247(text,text) to authenticated;
notify pgrst, 'reload schema';