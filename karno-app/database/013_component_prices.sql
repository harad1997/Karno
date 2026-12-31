CREATE TABLE IF NOT EXISTS public.component_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  component_type text NOT NULL CHECK (component_type IN ('profile', 'glass', 'hardware')),
  component_key text NOT NULL,
  variant text NOT NULL DEFAULT '',
  unit text NOT NULL,
  price numeric(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, component_type, component_key, variant)
);
CREATE INDEX IF NOT EXISTS component_prices_workspace_idx ON public.component_prices(workspace_id, component_type);
ALTER TABLE public.component_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.component_prices FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.component_prices TO authenticated;
DROP POLICY IF EXISTS "workspace members manage component prices" ON public.component_prices;
CREATE POLICY "workspace members manage component prices"
ON public.component_prices FOR ALL TO authenticated
USING (public.is_workspace_member(component_prices.workspace_id))
WITH CHECK (public.is_workspace_member(component_prices.workspace_id));
