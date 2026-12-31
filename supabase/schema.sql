-- ===================================================================
-- دكان البيت — جداول قاعدة البيانات على Supabase
-- شغّل الملف ده مرة واحدة من: SQL Editor > New query > Run
-- ===================================================================

create extension if not exists "pgcrypto";

-- ---------- الأصناف ----------
create table if not exists products (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  category      text default '',
  unit          text default '',
  cost_price    numeric(12,2) not null default 0,
  sale_price    numeric(12,2) not null default 0,
  stock_qty     numeric(12,2) not null default 0,
  low_stock_at  numeric(12,2) not null default 0,
  expiry_date   date,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------- العملاء ----------
create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone      text default '',
  address    text default '',
  notes      text default '',
  created_at timestamptz not null default now()
);

-- ---------- الطلبات ----------
create sequence if not exists order_no_seq start 1001;

create table if not exists orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       integer not null default nextval('order_no_seq'),
  customer_id    uuid references customers(id) on delete set null,
  customer_name  text default '',
  status         text not null default 'new'
                 check (status in ('new','confirmed','delivered','canceled')),
  order_date     date not null default current_date,
  subtotal       numeric(12,2) not null default 0,
  discount       numeric(12,2) not null default 0,
  delivery_fee   numeric(12,2) not null default 0,
  total          numeric(12,2) not null default 0,
  paid           numeric(12,2) not null default 0,
  notes          text default '',
  created_at     timestamptz not null default now()
);

-- ---------- أصناف الطلب ----------
create table if not exists order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  product_id  uuid references products(id) on delete set null,
  name        text not null,
  unit        text default '',
  qty         numeric(12,2) not null default 1,
  unit_price  numeric(12,2) not null default 0,
  cost_price  numeric(12,2) not null default 0
);

-- ---------- حركة المخزون ----------
create table if not exists movements (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  kind       text not null check (kind in ('in','out','adjust')),
  qty        numeric(12,2) not null,
  unit_cost  numeric(12,2) default 0,
  note       text default '',
  created_at timestamptz not null default now()
);

-- ---------- فهارس ----------
create index if not exists orders_created_idx    on orders (created_at desc);
create index if not exists orders_date_idx       on orders (order_date desc);
create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists products_name_idx     on products (name);
create index if not exists movements_product_idx on movements (product_id);

-- ===================================================================
-- الأمان: قفل الجداول على أي حد مش داخل بحساب، وفتحها للمستخدمين
-- المسجّلين بس (عبدالله وأهل بيته). مفيش وصول مجهول.
-- ===================================================================
alter table products    enable row level security;
alter table customers   enable row level security;
alter table orders      enable row level security;
alter table order_items enable row level security;
alter table movements   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['products','customers','orders','order_items','movements'] loop
    execute format('drop policy if exists "app users all" on %I', t);
    execute format('create policy "app users all" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
