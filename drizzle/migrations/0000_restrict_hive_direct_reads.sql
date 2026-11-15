DROP POLICY IF EXISTS "public read" ON public.hive_bots;
DROP POLICY IF EXISTS "public read" ON public.hive_experiments;
DROP POLICY IF EXISTS "public read" ON public.hive_messages;
DROP POLICY IF EXISTS "public read" ON public.hive_reports;
DROP POLICY IF EXISTS "public read" ON public.hive_state;
REVOKE ALL ON public.hive_bots, public.hive_experiments, public.hive_messages, public.hive_reports, public.hive_state FROM anon, authenticated;
GRANT ALL ON public.hive_bots, public.hive_experiments, public.hive_messages, public.hive_reports, public.hive_state TO service_role;