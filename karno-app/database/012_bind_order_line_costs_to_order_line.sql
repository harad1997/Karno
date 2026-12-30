
DROP POLICY IF EXISTS "workspace members manage order line costs" ON public.order_line_costs;
CREATE POLICY "workspace members manage order line costs"
ON public.order_line_costs FOR ALL TO authenticated
USING (public.is_workspace_member(order_line_costs.workspace_id))
WITH CHECK (
  public.is_workspace_member(order_line_costs.workspace_id)
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.order_lines ol ON ol.order_id = o.id
    WHERE o.id = order_line_costs.order_id
      AND ol.id = order_line_costs.order_line_id
      AND o.workspace_id = order_line_costs.workspace_id
      AND o.order_type = 'sale'
  )
);
