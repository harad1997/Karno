alter table public.order_lines
  add column if not exists product_color text;

alter table public.order_lines
  drop constraint if exists order_lines_product_color_check;

alter table public.order_lines
  add constraint order_lines_product_color_check
  check (product_color is null or product_color in ('سفید', 'مشکی', 'لمینت'));
