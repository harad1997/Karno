-- Keep sales production stages and add the purchase-specific stages.
ALTER TABLE public.orders
DROP CONSTRAINT IF EXISTS orders_production_stage_check;

ALTER TABLE public.orders
ADD CONSTRAINT orders_production_stage_check
CHECK (production_stage IN (
  'registered',
  'waiting_production',
  'in_production',
  'ready_for_installation',
  'installing',
  'delivered',
  'in_transit',
  'received'
));

ALTER TABLE public.orders
ALTER COLUMN production_stage SET DEFAULT 'registered';
