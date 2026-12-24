REVOKE ALL ON FUNCTION public.create_workspace(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_workspace(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;

DROP POLICY IF EXISTS "owners can update their workspaces" ON public.workspaces;
DROP POLICY IF EXISTS "owners can delete their workspaces" ON public.workspaces;

CREATE POLICY "owners can update their workspaces"
ON public.workspaces FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id
    AND wm.user_id = (select auth.uid())
    AND wm.role = 'owner'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id
    AND wm.user_id = (select auth.uid())
    AND wm.role = 'owner'
));

CREATE POLICY "owners can delete their workspaces"
ON public.workspaces FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id = workspaces.id
    AND wm.user_id = (select auth.uid())
    AND wm.role = 'owner'
));
