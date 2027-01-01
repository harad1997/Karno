create or replace function public.delete_empty_workspace(p_workspace_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_table record;
  v_has_data boolean;
begin
  if auth.uid() is null then
    raise exception 'احراز هویت انجام نشده است.';
  end if;

  select wm.role into v_role
  from public.workspace_members wm
  where wm.workspace_id = p_workspace_id and wm.user_id = auth.uid()
  limit 1;

  if v_role is distinct from 'owner' then
    raise exception 'فقط مالک کارگاه می‌تواند آن را حذف کند.';
  end if;

  for v_table in
    select distinct n.nspname as schema_name, c.relname as relation_name
    from pg_constraint fk
    join pg_class c on c.oid = fk.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where fk.contype = 'f'
      and fk.confrelid = 'public.workspaces'::regclass
      and n.nspname = 'public'
      and c.relname <> 'workspace_members'
  loop
    execute format('select exists(select 1 from %I.%I where workspace_id = $1)', v_table.schema_name, v_table.relation_name)
      into v_has_data using p_workspace_id;
    if v_has_data then
      raise exception 'این کارگاه اطلاعات ثبت‌شده دارد و برای جلوگیری از حذف اطلاعات، حذف آن مجاز نیست.';
    end if;
  end loop;

  delete from public.workspaces where id = p_workspace_id;
  if not found then
    raise exception 'کارگاه پیدا نشد.';
  end if;
end;
$$;

revoke all on function public.delete_empty_workspace(uuid) from public, anon, authenticated;
grant execute on function public.delete_empty_workspace(uuid) to authenticated;
