ALTER TABLE public.stock_movements
  ADD COLUMN IF NOT EXISTS order_line_id uuid
  REFERENCES public.order_lines(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS stock_movements_order_line_idx
  ON public.stock_movements(order_line_id)
  WHERE order_line_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.save_order_line_materials(
  p_order_line_id uuid,
  p_materials jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order_id uuid;
  v_workspace_id uuid;
  v_line_description text;
  v_item record;
  v_balance numeric;
  v_required numeric;
  v_row record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'برای ثبت مصرف باید وارد حساب کاربری شوی.';
  END IF;

  IF jsonb_typeof(p_materials) <> 'array' THEN
    RAISE EXCEPTION 'فهرست مواد ارسالی معتبر نیست.';
  END IF;

  SELECT ol.order_id, o.workspace_id, ol.description
    INTO v_order_id, v_workspace_id, v_line_description
  FROM public.order_lines ol
  JOIN public.orders o ON o.id = ol.order_id
  WHERE ol.id = p_order_line_id
    AND o.order_type = 'sale'
    AND public.is_workspace_member(o.workspace_id);

  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'قلم سفارش پیدا نشد یا دسترسی به آن وجود ندارد.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_materials) AS x(item_id uuid, consumed numeric, waste numeric)
    WHERE x.consumed IS NULL OR x.waste IS NULL OR x.consumed < 0 OR x.waste < 0
  ) THEN
    RAISE EXCEPTION 'مقادیر مصرف و ضایعات نمی‌توانند منفی یا خالی باشند.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_materials) AS x(item_id uuid, consumed numeric, waste numeric)
    GROUP BY x.item_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'هر کالا باید فقط یک‌بار در فهرست مواد هر محصول ثبت شود.';
  END IF;

  FOR v_item IN
    SELECT x.item_id, x.consumed, x.waste
    FROM jsonb_to_recordset(p_materials) AS x(item_id uuid, consumed numeric, waste numeric)
    WHERE x.consumed > 0 OR x.waste > 0
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = v_item.item_id
        AND i.workspace_id = v_workspace_id
        AND i.is_active = true
    ) THEN
      RAISE EXCEPTION 'یکی از کالاهای انتخاب‌شده در فهرست فعال انبار وجود ندارد.';
    END IF;

    SELECT COALESCE(SUM(
      CASE
        WHEN sm.movement_type IN ('receipt', 'return') THEN sm.quantity
        WHEN sm.movement_type IN ('consumption', 'waste') THEN -sm.quantity
        WHEN sm.movement_type = 'adjustment' AND COALESCE(sm.notes, '') LIKE '__karno_count_increase__%' THEN sm.quantity
        WHEN sm.movement_type = 'adjustment' AND COALESCE(sm.notes, '') LIKE '__karno_count_decrease__%' THEN -sm.quantity
        ELSE 0
      END
    ), 0)
    INTO v_balance
    FROM public.stock_movements sm
    WHERE sm.workspace_id = v_workspace_id
      AND sm.item_id = v_item.item_id
      AND (sm.order_line_id IS NULL OR sm.order_line_id <> p_order_line_id);

    v_required := v_item.consumed + v_item.waste;
    IF v_required > v_balance THEN
      SELECT i.name INTO v_line_description FROM public.items i WHERE i.id = v_item.item_id;
      RAISE EXCEPTION 'موجودی کافی برای کالای «%» نیست. موجودی قابل استفاده: %', v_line_description, v_balance;
    END IF;
  END LOOP;

  DELETE FROM public.stock_movements
  WHERE workspace_id = v_workspace_id
    AND order_line_id = p_order_line_id
    AND movement_type IN ('consumption', 'waste');

  FOR v_row IN
    SELECT x.item_id, x.consumed, x.waste, COALESCE(x.notes, '') AS notes
    FROM jsonb_to_recordset(p_materials) AS x(item_id uuid, consumed numeric, waste numeric, notes text)
    WHERE x.consumed > 0 OR x.waste > 0
  LOOP
    IF v_row.consumed > 0 THEN
      INSERT INTO public.stock_movements (
        workspace_id, item_id, order_id, order_line_id, movement_type, quantity, unit, occurred_at, notes
      )
      SELECT v_workspace_id, i.id, v_order_id, p_order_line_id, 'consumption',
             v_row.consumed, i.unit, now(),
             'مصرف محصول: ' || v_line_description || CASE WHEN v_row.notes <> '' THEN ' · ' || v_row.notes ELSE '' END
      FROM public.items i WHERE i.id = v_row.item_id;
    END IF;

    IF v_row.waste > 0 THEN
      INSERT INTO public.stock_movements (
        workspace_id, item_id, order_id, order_line_id, movement_type, quantity, unit, occurred_at, notes
      )
      SELECT v_workspace_id, i.id, v_order_id, p_order_line_id, 'waste',
             v_row.waste, i.unit, now(),
             'ضایعات محصول: ' || v_line_description || CASE WHEN v_row.notes <> '' THEN ' · ' || v_row.notes ELSE '' END
      FROM public.items i WHERE i.id = v_row.item_id;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.save_order_line_materials(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_order_line_materials(uuid, jsonb) TO authenticated;
