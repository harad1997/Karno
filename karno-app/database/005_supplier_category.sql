-- Add the type of goods purchased from each supplier.
ALTER TABLE public.contacts
ADD COLUMN IF NOT EXISTS supplier_category text;
