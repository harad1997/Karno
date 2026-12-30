CREATE TABLE IF NOT EXISTS public.order_line_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  order_line_id uuid NOT NULL UNIQUE REFERENCES public.order_lines(id) ON DELETE CASCADE,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_cost numeric(18,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_line_costs_details_object CHECK (jsonb_typeof(details) = 'object')
);

CREATE INDEX IF NOT EXISTS order_line_costs_workspace_order_idx
  ON public.order_line_costs(workspace_id, order_id);

ALTER TABLE public.order_line_costs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_line_costs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.order_line_costs TO authenticated;

DROP POLICY IF EXISTS "workspace members manage order line costs" ON public.order_line_costs;
CREATE POLICY "workspace members manage order line costs"
ON public.order_line_costs FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (
  public.is_workspace_member(workspace_id)
  AND EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = order_id
      AND o.workspace_id = workspace_id
      AND o.order_type = 'sale'
  )
);
