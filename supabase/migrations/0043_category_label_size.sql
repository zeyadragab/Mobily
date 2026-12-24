-- Label size per category (barcode labels). NULL = use the size picked on the Products page.
alter table public.categories
  add column if not exists label_size text
  check (label_size is null or label_size in ('50x28', '58x40', '50x40', '38x25'));
