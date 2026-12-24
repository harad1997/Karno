-- Karno authentication, workspace ownership, and tenant isolation.
-- Each authenticated user can only access data in workspaces they belong to.

ALTER TABLE public.workspace_members
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS workspace_members_workspace_user_uidx
  ON public.workspace_members(workspace_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_workspace(p_name text, p_trade_type text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_workspace_id uuid;
  v_user_id uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_name IS NULL OR length(trim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Workspace name is required';
  END IF;

  INSERT INTO public.workspaces(name, trade_type)
  VALUES (trim(p_name), nullif(trim(p_trade_type), ''))
  RETURNING id INTO v_workspace_id;

  INSERT INTO public.workspace_members(workspace_id, user_id, display_name, email, role)
  VALUES (v_workspace_id, v_user_id, coalesce(nullif(v_email, ''), 'مدیر کارگاه'), v_email, 'owner');

  RETURN v_workspace_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_workspace(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_workspace(text, text) TO authenticated;

-- Workspace visibility and ownership.
CREATE POLICY "members can view their workspaces"
ON public.workspaces FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id AND wm.user_id = auth.uid()
));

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

-- Members can see the roster of their own workspace; membership changes are handled by trusted server functions.
CREATE POLICY "members can view workspace roster"
ON public.workspace_members FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members mine
  WHERE mine.workspace_id = workspace_members.workspace_id AND mine.user_id = auth.uid()
));

-- Workspace-scoped access for business records.
CREATE POLICY "workspace members manage contacts"
ON public.contacts FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = contacts.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = contacts.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage item groups"
ON public.item_groups FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = item_groups.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = item_groups.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage items"
ON public.items FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = items.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = items.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage orders"
ON public.orders FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = orders.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = orders.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage order lines"
ON public.order_lines FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1
  FROM public.orders o
  JOIN public.workspace_members wm ON wm.workspace_id = o.workspace_id
  WHERE o.id = order_lines.order_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1
  FROM public.orders o
  JOIN public.workspace_members wm ON wm.workspace_id = o.workspace_id
  WHERE o.id = order_lines.order_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage payments"
ON public.payments FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = payments.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = payments.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage stock movements"
ON public.stock_movements FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = stock_movements.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = stock_movements.workspace_id AND wm.user_id = auth.uid()
));

CREATE POLICY "workspace members manage attachments"
ON public.attachments FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = attachments.workspace_id AND wm.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = attachments.workspace_id AND wm.user_id = auth.uid()
));
