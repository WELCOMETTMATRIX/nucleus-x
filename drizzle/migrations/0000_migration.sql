CREATE TABLE public.hive_state (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  cycle int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'running',
  lock_until timestamptz NOT NULL DEFAULT 'epoch',
  best jsonb,
  factors jsonb NOT NULL DEFAULT '{}'::jsonb,
  discoveries jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_experiments bigint NOT NULL DEFAULT 0,
  last_run_at timestamptz,
  last_error text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.hive_state (id) VALUES (1);

CREATE TABLE public.hive_bots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL,
  colony int NOT NULL,
  strategy text NOT NULL DEFAULT 'swarm',
  pos jsonb NOT NULL,
  vel jsonb NOT NULL,
  best_pos jsonb NOT NULL,
  best_score double precision NOT NULL DEFAULT -1e9,
  experiments int NOT NULL DEFAULT 0,
  stagnation int NOT NULL DEFAULT 0,
  generation int NOT NULL DEFAULT 0,
  parent_id uuid,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hive_bots (active, colony);

CREATE TABLE public.hive_experiments (
  id bigserial PRIMARY KEY,
  cycle int NOT NULL,
  bot_id uuid,
  bot_name text,
  colony int NOT NULL,
  params jsonb NOT NULL,
  metrics jsonb NOT NULL,
  score double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hive_experiments (cycle DESC);
CREATE INDEX ON public.hive_experiments (score DESC);

CREATE TABLE public.hive_reports (
  id bigserial PRIMARY KEY,
  cycle int NOT NULL UNIQUE,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.hive_messages (
  id bigserial PRIMARY KEY,
  cycle int NOT NULL,
  from_name text NOT NULL,
  from_role text NOT NULL,
  colony int,
  kind text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.hive_messages (cycle DESC);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['hive_state','hive_bots','hive_experiments','hive_reports','hive_messages'] LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "public read" ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
  END LOOP;
END $$;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;