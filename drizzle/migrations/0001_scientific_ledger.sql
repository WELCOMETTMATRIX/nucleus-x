CREATE TABLE public.hive_ledger (
  key text PRIMARY KEY,
  kind text NOT NULL,
  statement text NOT NULL,
  status text NOT NULL,
  domain text NOT NULL DEFAULT 'plasma-fusion',
  variables text[] NOT NULL DEFAULT '{}',
  links text[] NOT NULL DEFAULT '{}',
  detail jsonb NOT NULL DEFAULT '{}',
  history jsonb NOT NULL DEFAULT '[]',
  tests integer NOT NULL DEFAULT 0,
  failures integer NOT NULL DEFAULT 0,
  first_cycle integer NOT NULL,
  last_cycle integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.hive_ledger TO service_role;
ALTER TABLE public.hive_ledger ENABLE ROW LEVEL SECURITY;