-- Additive progress + archive read. Deploy to staging first. No session or game state is written.
BEGIN;
CREATE OR REPLACE FUNCTION public.academy_poll330(player uuid, after_seq bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $body$
DECLARE activity jsonb; progress jsonb;
BEGIN
  IF player IS NULL OR player IS DISTINCT FROM auth.uid() OR after_seq IS NULL OR after_seq < 0 THEN
    RAISE EXCEPTION 'Invalid progress request';
  END IF;
  -- The existing pull checks the member session and limits the result to sixteen events.
  activity := public.academy_sync246('pull', jsonb_build_object('owner',player,'after',after_seq));
  SELECT jsonb_build_object('owner',p.owner,'revision',p.revision,'modified',p.modified)
    INTO progress FROM public.academy_progress p WHERE p.owner=player;
  RETURN jsonb_build_object('owner',player,'after',after_seq,'progress',progress,'rows',activity->'rows');
END
$body$;
REVOKE ALL ON FUNCTION public.academy_poll330(uuid,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.academy_poll330(uuid,bigint) TO authenticated;
COMMIT;
