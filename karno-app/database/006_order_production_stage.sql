ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS production_stage text NOT NULL DEFAULT 'registered'
CHECK (production_stage IN (
  'registered',
  'waiting_production',
  'in_production',
  'ready_for_installation',
  'installing',
  'delivered'
));
