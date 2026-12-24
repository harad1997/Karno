-- Avoid recursive RLS evaluation when checking workspace membership.
CREATE OR REPLACE FUNCTION public.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;

DROP POLICY IF EXISTS "members can view their workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "owners can update their workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "owners can delete their workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "members can view workspace roster" ON public.workspace_members;
DROP POLICY IF EXISTS "workspace members manage contacts" ON public.contacts;
DROP POLICY IF EXISTS "workspace members manage item groups" ON public.item_groups;
DROP POLICY IF EXISTS "workspace members manage items" ON public.items;
DROP POLICY IF EXISTS "workspace members manage orders" ON public.orders;
DROP POLICY IF EXISTS "workspace members manage order lines" ON public.order_lines;
DROP POLICY IF EXISTS "workspace members manage payments" ON public.payments;
DROP POLICY IF EXISTS "workspace members manage stock movements" ON public.stock_movements;
DROP POLICY IF EXISTS "workspace members manage attachments" ON public.attachments;

CREATE POLICY "members can view their workspaces"
ON public.workspaces FOR SELECT TO authenticated
USING (public.is_workspace_member(id));

CREATE POLICY "owners can update their workspaces"
ON public.workspaces FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id AND wm.user_id = auth.uid() AND wm.role = 'owner'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id AND wm.user_id = auth.uid() AND wm.role = 'owner'
));

CREATE POLICY "owners can delete their workspaces"
ON public.workspaces FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id AND wm.user_id = auth.uid() AND wm.role = 'owner'
));

CREATE POLICY "members can view workspace roster"
ON public.workspace_members FOR SELECT TO authenticated
USING (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage contacts"
ON public.contacts FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage item groups"
ON public.item_groups FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage items"
ON public.items FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage orders"
ON public.orders FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage order lines"
ON public.order_lines FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_lines.order_id AND public.is_workspace_member(o.workspace_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.orders o
  WHERE o.id = order_lines.order_id AND public.is_workspace_member(o.workspace_id)
));

CREATE POLICY "workspace members manage payments"
ON public.payments FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage stock movements"
ON public.stock_movements FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "workspace members manage attachments"
ON public.attachments FOR ALL TO authenticated
USING (public.is_workspace_member(workspace_id))
WITH CHECK (public.is_workspace_member(workspace_id));
