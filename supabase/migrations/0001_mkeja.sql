-- =============================================================================
-- MKeja database
-- Run with the Supabase CLI (`supabase db push`) or paste into the SQL editor.
--
-- Security model
--   * Row-level security is on for every table. People only see rows for homes
--     they rent, own or operate.
--   * Clients never write money, status or access fields directly. Those changes
--     go through SECURITY DEFINER functions below, which check who is calling.
--   * Payment results are written only by the server (service role) after the
--     M-Pesa callback has been verified with Safaricom.
-- =============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------- enums
create type public.app_role       as enum ('tenant', 'homeowner', 'operator', 'shopper');
create type public.unit_status    as enum ('occupied', 'vacant', 'listed');
create type public.invoice_kind   as enum ('rent', 'service_charge', 'utility', 'management_fee', 'order');
create type public.invoice_status as enum ('unpaid', 'pending', 'paid', 'void');
create type public.payment_status as enum ('pending', 'success', 'failed', 'unmatched');
create type public.pass_kind      as enum ('Guest', 'Delivery', 'Rideshare', 'Service');
create type public.pass_status    as enum ('active', 'used', 'cancelled');
create type public.gate_status    as enum ('waiting', 'admitted', 'denied');
create type public.repair_stage   as enum ('requested', 'assigned', 'in_progress', 'done');
create type public.app_stage      as enum ('new', 'screening', 'offer', 'signed', 'rejected');
create type public.listing_status as enum ('live', 'reserved', 'sold', 'removed');
create type public.order_status   as enum ('awaiting_payment', 'paid', 'picked_up', 'on_the_way', 'delivered', 'cancelled');
create type public.review_status  as enum ('pending', 'verified', 'rejected');

-- ---------------------------------------------------------------------- tables
create table public.orgs (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  kra_pin    text,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null default '',
  phone      text,
  roles      public.app_role[] not null default '{shopper}',
  org_id     uuid references public.orgs (id),          -- set for operator staff only
  created_at timestamptz not null default now()
);

create table public.estates (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  name       text not null,
  area       text,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

create table public.units (
  id           uuid primary key default gen_random_uuid(),
  estate_id    uuid references public.estates (id) on delete set null,  -- null when the owner manages it
  estate_name  text not null,
  code         text not null,
  beds         text not null default '1 bed',
  status       public.unit_status not null default 'vacant',
  rent_kes     integer not null check (rent_kes >= 0),
  value_kes    bigint check (value_kes >= 0),
  bought_kes   bigint check (bought_kes >= 0),
  owner_id     uuid references public.profiles (id) on delete set null,
  vacant_since timestamptz default now(),
  listed_at    timestamptz,
  created_at   timestamptz not null default now(),
  unique (estate_name, code)
);

create table public.leases (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  tenant_id   uuid not null references public.profiles (id) on delete cascade,
  starts_on   date not null,
  ends_on     date not null,
  rent_kes    integer not null check (rent_kes > 0),
  deposit_kes integer not null default 0 check (deposit_kes >= 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (ends_on > starts_on)
);
create unique index leases_one_active_per_unit on public.leases (unit_id) where active;

create table public.invoices (
  id             uuid primary key default gen_random_uuid(),
  unit_id        uuid references public.units (id) on delete set null,
  payer_id       uuid references public.profiles (id) on delete set null,
  kind           public.invoice_kind not null,
  period         date,                                   -- first day of the billing month
  description    text not null,
  amount_kes     integer not null check (amount_kes > 0),
  due_on         date,
  status         public.invoice_status not null default 'unpaid',
  etims_required boolean not null default false,
  etims_receipt  text,
  paid_at        timestamptz,
  created_at     timestamptz not null default now()
);
create unique index invoices_one_per_period on public.invoices (unit_id, kind, period)
  where period is not null and kind in ('rent', 'service_charge');

create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  invoice_id          uuid references public.invoices (id) on delete set null,
  payer_id            uuid references public.profiles (id) on delete set null,
  method              text not null default 'mpesa' check (method in ('mpesa', 'bank', 'card')),
  amount_kes          integer not null check (amount_kes > 0),
  phone               text,
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt       text unique,                        -- blocks replayed callbacks
  bill_ref            text,                               -- account number typed on a paybill (C2B)
  status              public.payment_status not null default 'pending',
  result_desc         text,
  raw                 jsonb,
  created_at          timestamptz not null default now(),
  completed_at        timestamptz
);

create table public.payouts (
  id                 uuid primary key default gen_random_uuid(),
  unit_id            uuid not null references public.units (id) on delete cascade,
  owner_id           uuid not null references public.profiles (id) on delete cascade,
  period             date not null,
  gross_kes          integer not null,
  management_fee_kes integer not null default 0,
  service_charge_kes integer not null default 0,
  reserve_kes        integer not null default 0,
  net_kes            integer not null,
  paid_at            timestamptz,
  unique (unit_id, period)
);

create table public.visitor_passes (
  id         uuid primary key default gen_random_uuid(),
  unit_id    uuid not null references public.units (id) on delete cascade,
  host_id    uuid not null references public.profiles (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  phone      text,
  kind       public.pass_kind not null,
  valid_from timestamptz not null,
  valid_to   timestamptz not null,
  code       text not null check (code ~ '^[0-9]{4}$'),
  qr_token   text not null unique default encode(gen_random_bytes(24), 'hex'),
  status     public.pass_status not null default 'active',
  created_at timestamptz not null default now(),
  check (valid_to > valid_from)
);

create table public.gate_events (
  id         uuid primary key default gen_random_uuid(),
  unit_id    uuid not null references public.units (id) on delete cascade,
  pass_id    uuid references public.visitor_passes (id) on delete set null,
  name       text not null,
  kind       public.pass_kind not null,
  status     public.gate_status not null default 'waiting',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.vendors (
  id     uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  name   text not null,
  trade  text not null,
  phone  text,
  rating numeric(2, 1) check (rating between 0 and 5)
);

create table public.repairs (
  id            uuid primary key default gen_random_uuid(),
  unit_id       uuid not null references public.units (id) on delete cascade,
  reporter_id   uuid references public.profiles (id) on delete set null,
  description   text not null check (char_length(description) between 3 and 2000),
  photo_paths   text[] not null default '{}',
  triage        jsonb,
  stage         public.repair_stage not null default 'requested',
  vendor_id     uuid references public.vendors (id) on delete set null,
  scheduled_for timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.pets (
  id         uuid primary key default gen_random_uuid(),
  unit_id    uuid not null references public.units (id) on delete cascade,
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  name       text not null,
  species    text not null,
  status     public.review_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  pet_id       uuid references public.pets (id) on delete cascade,
  kind         text not null,
  storage_path text not null,
  status       public.review_status not null default 'pending',
  check_result jsonb,
  created_at   timestamptz not null default now()
);

create table public.listings (
  id          uuid primary key default gen_random_uuid(),
  seller_id   uuid not null references public.profiles (id) on delete cascade,
  seller_name text not null,                               -- display name, so buyers never read profiles
  title       text not null check (char_length(title) between 2 and 80),
  price_kes   integer not null check (price_kes > 0),
  category    text not null check (category in ('furniture', 'electronics', 'appliances')),
  condition   text not null default 'Good' check (condition in ('Like new', 'Good', 'Fair')),
  area        text not null default '',
  photo_paths text[] not null default '{}',
  views       integer not null default 0,
  saves       integer not null default 0,
  status      public.listing_status not null default 'live',
  created_at  timestamptz not null default now()
);

create table public.orders (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id   uuid not null references public.profiles (id) on delete cascade,
  seller_id  uuid not null references public.profiles (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete set null,
  amount_kes integer not null check (amount_kes > 0),
  delivery   text not null check (delivery in ('pickup', 'delivery')),
  status     public.order_status not null default 'awaiting_payment',
  created_at timestamptz not null default now()
);

create table public.applications (
  id             uuid primary key default gen_random_uuid(),
  unit_id        uuid not null references public.units (id) on delete cascade,
  applicant_id   uuid references public.profiles (id) on delete set null,
  applicant_name text not null,
  score          integer check (score between 0 and 100),
  stage          public.app_stage not null default 'new',
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------- indexes
create index on public.units (owner_id);
create index on public.units (estate_id);
create index on public.leases (tenant_id) where active;
create index on public.invoices (payer_id, status);
create index on public.invoices (unit_id, status);
create index on public.payments (invoice_id);
create index on public.payments (status) where status in ('pending', 'unmatched');
create index on public.visitor_passes (unit_id, status, valid_to);
create index on public.gate_events (unit_id, status);
create index on public.repairs (unit_id, stage);
create index on public.listings (status, created_at desc);
create index on public.orders (buyer_id);
create index on public.orders (seller_id);
create index on public.applications (unit_id, stage);

-- ------------------------------------------------------------ updated_at trigger
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger repairs_touch      before update on public.repairs      for each row execute function public.touch_updated_at();
create trigger applications_touch before update on public.applications for each row execute function public.touch_updated_at();

-- ------------------------------------------------------- new user -> profile row
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.phone)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- --------------------------------------------------------------- access helpers
-- SECURITY DEFINER so policies can call them without recursing through RLS.
create or replace function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and r = any (p.roles));
$$;

create or replace function public.my_org() returns uuid
language sql stable security definer set search_path = public as $$
  select p.org_id from public.profiles p where p.id = auth.uid() and 'operator' = any (p.roles);
$$;

create or replace function public.operates_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.units x join public.estates e on e.id = x.estate_id
    where x.id = u and e.org_id = public.my_org()
  );
$$;

create or replace function public.rents_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.leases l where l.unit_id = u and l.tenant_id = auth.uid() and l.active);
$$;

create or replace function public.owns_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.units x where x.id = u and x.owner_id = auth.uid());
$$;

create or replace function public.can_see_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.rents_unit(u) or public.owns_unit(u) or public.operates_unit(u);
$$;

-- ------------------------------------------------------------------------- RLS
alter table public.orgs           enable row level security;
alter table public.profiles       enable row level security;
alter table public.estates        enable row level security;
alter table public.units          enable row level security;
alter table public.leases         enable row level security;
alter table public.invoices       enable row level security;
alter table public.payments       enable row level security;
alter table public.payouts        enable row level security;
alter table public.visitor_passes enable row level security;
alter table public.gate_events    enable row level security;
alter table public.vendors        enable row level security;
alter table public.repairs        enable row level security;
alter table public.pets           enable row level security;
alter table public.documents      enable row level security;
alter table public.listings       enable row level security;
alter table public.orders         enable row level security;
alter table public.applications   enable row level security;

-- Profiles: people can edit their name and phone, never their roles or org.
create policy profiles_read on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or exists (
    select 1 from public.leases l
    where l.tenant_id = profiles.id and l.active
      and (public.owns_unit(l.unit_id) or public.operates_unit(l.unit_id))
  )
  or exists (
    select 1 from public.applications a
    where a.applicant_id = profiles.id and public.operates_unit(a.unit_id)
  )
);
create policy profiles_edit on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

create policy orgs_read on public.orgs for select to authenticated using (id = public.my_org());

create policy estates_read on public.estates for select to authenticated using (
  org_id = public.my_org()
  or exists (select 1 from public.units x where x.estate_id = estates.id and (public.rents_unit(x.id) or public.owns_unit(x.id)))
);

create policy units_read on public.units for select to authenticated using (public.can_see_unit(id));

create policy leases_read on public.leases for select to authenticated using (
  tenant_id = (select auth.uid()) or public.owns_unit(unit_id) or public.operates_unit(unit_id)
);
create policy leases_write on public.leases for all to authenticated
  using (public.operates_unit(unit_id)) with check (public.operates_unit(unit_id));

create policy invoices_read on public.invoices for select to authenticated using (
  payer_id = (select auth.uid())
  or (unit_id is not null and (public.owns_unit(unit_id) or public.operates_unit(unit_id)))
);
create policy invoices_raise on public.invoices for insert to authenticated with check (
  unit_id is not null and public.operates_unit(unit_id) and status = 'unpaid' and paid_at is null
);

create policy payments_read on public.payments for select to authenticated using (
  payer_id = (select auth.uid())
  or exists (select 1 from public.invoices i where i.id = payments.invoice_id and public.operates_unit(i.unit_id))
  or (status = 'unmatched' and public.my_org() is not null)
);

create policy payouts_read on public.payouts for select to authenticated using (
  owner_id = (select auth.uid()) or public.operates_unit(unit_id)
);

create policy passes_read on public.visitor_passes for select to authenticated using (
  host_id = (select auth.uid()) or public.operates_unit(unit_id)
);

create policy gate_read on public.gate_events for select to authenticated using (
  public.rents_unit(unit_id) or public.operates_unit(unit_id)
);
create policy gate_log_arrival on public.gate_events for insert to authenticated with check (
  public.operates_unit(unit_id) and status = 'waiting' and decided_by is null
);

create policy vendors_all on public.vendors for all to authenticated
  using (org_id = public.my_org()) with check (org_id = public.my_org());

create policy repairs_read on public.repairs for select to authenticated using (
  reporter_id = (select auth.uid()) or public.can_see_unit(unit_id)
);
create policy repairs_report on public.repairs for insert to authenticated with check (
  reporter_id = (select auth.uid())
  and (public.rents_unit(unit_id) or public.owns_unit(unit_id))
  and stage = 'requested' and vendor_id is null
);

create policy pets_read on public.pets for select to authenticated using (
  owner_id = (select auth.uid()) or public.operates_unit(unit_id)
);
create policy pets_register on public.pets for insert to authenticated with check (
  owner_id = (select auth.uid()) and public.rents_unit(unit_id) and status = 'pending'
);
create policy pets_review on public.pets for update to authenticated
  using (public.operates_unit(unit_id)) with check (public.operates_unit(unit_id));

create policy documents_read on public.documents for select to authenticated using (
  owner_id = (select auth.uid())
  or exists (select 1 from public.pets p where p.id = documents.pet_id and public.operates_unit(p.unit_id))
);
create policy documents_add on public.documents for insert to authenticated with check (
  owner_id = (select auth.uid()) and status = 'pending' and check_result is null
);

-- Listings are public while live, so anyone can shop without an account.
create policy listings_read on public.listings for select to anon, authenticated using (
  status = 'live' or seller_id = (select auth.uid())
);
create policy listings_add on public.listings for insert to authenticated with check (
  seller_id = (select auth.uid()) and status = 'live' and views = 0 and saves = 0
);
create policy listings_edit on public.listings for update to authenticated
  using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()) and status in ('live', 'removed'));

create policy orders_read on public.orders for select to authenticated using (
  buyer_id = (select auth.uid()) or seller_id = (select auth.uid())
);

create policy applications_read on public.applications for select to authenticated using (
  applicant_id = (select auth.uid()) or public.operates_unit(unit_id)
);
create policy applications_apply on public.applications for insert to authenticated with check (
  applicant_id = (select auth.uid()) and stage = 'new' and score is null
);

-- ------------------------------------------------------------- guarded actions
-- Each function checks the caller, validates the transition and returns the row.

create or replace function public.add_owned_unit(p_code text, p_estate text, p_beds text, p_rent integer, p_value bigint)
returns public.units language plpgsql security definer set search_path = public as $$
declare u public.units;
begin
  if not public.has_role('homeowner') then
    raise exception 'Only homeowners can add units' using errcode = '42501';
  end if;
  if p_rent < 0 or p_value < 0 then
    raise exception 'Rent and value must be positive' using errcode = '22023';
  end if;
  insert into public.units (estate_name, code, beds, status, rent_kes, value_kes, bought_kes, owner_id, vacant_since)
  values (trim(p_estate), upper(trim(p_code)), p_beds, 'vacant', p_rent, p_value, p_value, auth.uid(), now())
  returning * into u;
  return u;
end $$;

create or replace function public.list_unit_for_leasing(p_unit uuid)
returns public.units language plpgsql security definer set search_path = public as $$
declare u public.units;
begin
  select * into u from public.units where id = p_unit for update;
  if not found or u.owner_id is distinct from auth.uid() then
    raise exception 'You can only list your own units' using errcode = '42501';
  end if;
  if u.status <> 'vacant' then
    raise exception 'Only an empty unit can be listed' using errcode = '22023';
  end if;
  update public.units set status = 'listed', listed_at = now() where id = p_unit returning * into u;
  return u;
end $$;

create or replace function public.create_visitor_pass(
  p_unit uuid, p_name text, p_phone text, p_kind public.pass_kind, p_from timestamptz, p_to timestamptz)
returns public.visitor_passes language plpgsql security definer set search_path = public as $$
declare
  v public.visitor_passes;
  v_code text;
  v_estate uuid;
  b bytea;
  tries int := 0;
begin
  if not public.rents_unit(p_unit) then
    raise exception 'You can only invite visitors to your own home' using errcode = '42501';
  end if;
  if p_to <= p_from or p_to - p_from > interval '3 days' or p_to < now() then
    raise exception 'A pass must end after it starts and last at most 3 days' using errcode = '22023';
  end if;
  if (select count(*) from public.visitor_passes
      where host_id = auth.uid() and status = 'active' and valid_to > now()) >= 20 then
    raise exception 'You have too many active passes. Cancel some first.' using errcode = '54000';
  end if;

  select estate_id into v_estate from public.units where id = p_unit;
  loop
    tries := tries + 1;
    b := gen_random_bytes(2);
    v_code := lpad(((get_byte(b, 0) * 256 + get_byte(b, 1)) % 10000)::text, 4, '0');
    exit when not exists (
      select 1 from public.visitor_passes vp join public.units x on x.id = vp.unit_id
      where vp.code = v_code and vp.status = 'active' and vp.valid_to > now()
        and x.estate_id is not distinct from v_estate
    );
    if tries > 50 then
      raise exception 'Could not generate a free gate code. Try again.' using errcode = '55000';
    end if;
  end loop;

  insert into public.visitor_passes (unit_id, host_id, name, phone, kind, valid_from, valid_to, code)
  values (p_unit, auth.uid(), trim(p_name), nullif(trim(p_phone), ''), p_kind, p_from, p_to, v_code)
  returning * into v;
  return v;
end $$;

create or replace function public.cancel_visitor_pass(p_pass uuid)
returns public.visitor_passes language plpgsql security definer set search_path = public as $$
declare v public.visitor_passes;
begin
  update public.visitor_passes set status = 'cancelled'
  where id = p_pass and host_id = auth.uid() and status = 'active'
  returning * into v;
  if not found then
    raise exception 'That pass is not active or is not yours' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function public.decide_gate_event(p_event uuid, p_admit boolean)
returns public.gate_events language plpgsql security definer set search_path = public as $$
declare g public.gate_events;
begin
  update public.gate_events
     set status = case when p_admit then 'admitted'::public.gate_status else 'denied'::public.gate_status end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_event and status = 'waiting' and public.rents_unit(unit_id)
  returning * into g;
  if not found then
    raise exception 'This visitor has already been dealt with' using errcode = '22023';
  end if;
  return g;
end $$;

-- Gate staff check a code or QR. Valid passes are admitted and logged; the host is notified by the app.
create or replace function public.verify_gate_pass(p_estate uuid, p_code text, p_qr text)
returns json language plpgsql security definer set search_path = public as $$
declare v public.visitor_passes; x public.units;
begin
  if public.my_org() is null or not exists (select 1 from public.estates where id = p_estate and org_id = public.my_org()) then
    raise exception 'Only gate staff for this estate can check passes' using errcode = '42501';
  end if;
  select vp.* into v from public.visitor_passes vp join public.units u on u.id = vp.unit_id
   where u.estate_id = p_estate and vp.status = 'active' and now() between vp.valid_from and vp.valid_to
     and ((p_qr is not null and vp.qr_token = p_qr) or (p_qr is null and vp.code = p_code))
   limit 1;
  if not found then
    return json_build_object('valid', false);
  end if;
  select * into x from public.units where id = v.unit_id;
  insert into public.gate_events (unit_id, pass_id, name, kind, status, decided_at)
  values (v.unit_id, v.id, v.name, v.kind, 'admitted', now());
  if v.kind in ('Delivery', 'Rideshare') then
    update public.visitor_passes set status = 'used' where id = v.id;
  end if;
  return json_build_object('valid', true, 'name', v.name, 'kind', v.kind, 'unit', x.code);
end $$;

create or replace function public.advance_repair(p_repair uuid, p_vendor uuid default null)
returns public.repairs language plpgsql security definer set search_path = public as $$
declare r public.repairs;
begin
  select * into r from public.repairs where id = p_repair for update;
  if not found or not public.operates_unit(r.unit_id) then
    raise exception 'Only the estate operator can update this repair' using errcode = '42501';
  end if;
  if r.stage = 'done' then
    raise exception 'This repair is already done' using errcode = '22023';
  end if;
  update public.repairs
     set stage = case r.stage when 'requested' then 'assigned'::public.repair_stage
                              when 'assigned' then 'in_progress'::public.repair_stage
                              else 'done'::public.repair_stage end,
         vendor_id = coalesce(p_vendor, r.vendor_id)
   where id = p_repair
  returning * into r;
  return r;
end $$;

create or replace function public.advance_application(p_app uuid)
returns public.applications language plpgsql security definer set search_path = public as $$
declare a public.applications;
begin
  select * into a from public.applications where id = p_app for update;
  if not found or not public.operates_unit(a.unit_id) then
    raise exception 'Only the estate operator can move applications' using errcode = '42501';
  end if;
  if a.stage in ('signed', 'rejected') then
    raise exception 'This application is closed' using errcode = '22023';
  end if;
  update public.applications
     set stage = case a.stage when 'new' then 'screening'::public.app_stage
                              when 'screening' then 'offer'::public.app_stage
                              else 'signed'::public.app_stage end
   where id = p_app
  returning * into a;
  return a;
end $$;

create or replace function public.create_order(p_listing uuid, p_delivery text)
returns json language plpgsql security definer set search_path = public as $$
declare l public.listings; v_invoice uuid; v_order uuid; v_amount integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to buy' using errcode = '42501';
  end if;
  if p_delivery not in ('pickup', 'delivery') then
    raise exception 'Choose pickup or delivery' using errcode = '22023';
  end if;
  select * into l from public.listings where id = p_listing and status = 'live' for update;
  if not found then
    raise exception 'This item is no longer available' using errcode = '22023';
  end if;
  if l.seller_id = auth.uid() then
    raise exception 'You cannot buy your own item' using errcode = '22023';
  end if;
  v_amount := l.price_kes + case when p_delivery = 'delivery' then 800 else 0 end;
  insert into public.invoices (payer_id, kind, description, amount_kes, status)
  values (auth.uid(), 'order', left('Marketplace: ' || l.title, 120), v_amount, 'unpaid')
  returning id into v_invoice;
  insert into public.orders (listing_id, buyer_id, seller_id, invoice_id, amount_kes, delivery)
  values (l.id, auth.uid(), l.seller_id, v_invoice, v_amount, p_delivery)
  returning id into v_order;
  -- Held while the buyer pays. The daily job releases unpaid holds after 30 minutes.
  update public.listings set status = 'reserved' where id = l.id;
  return json_build_object('order_id', v_order, 'invoice_id', v_invoice, 'amount_kes', v_amount);
end $$;

create or replace function public.match_payment(p_payment uuid, p_invoice uuid)
returns json language plpgsql security definer set search_path = public as $$
declare p public.payments; i public.invoices;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if not found or i.unit_id is null or not public.operates_unit(i.unit_id) then
    raise exception 'You can only match payments to invoices in your estates' using errcode = '42501';
  end if;
  select * into p from public.payments where id = p_payment and status = 'unmatched' for update;
  if not found then
    raise exception 'That payment is already matched' using errcode = '22023';
  end if;
  update public.payments set invoice_id = i.id, payer_id = i.payer_id, status = 'success', completed_at = now()
   where id = p.id;
  if p.amount_kes >= i.amount_kes then
    update public.invoices set status = 'paid', paid_at = now() where id = i.id;
  end if;
  return json_build_object('payment_id', p.id, 'invoice_id', i.id, 'invoice_paid', p.amount_kes >= i.amount_kes);
end $$;

-- Only signed-in users may call the guarded actions.
do $$
declare f text;
begin
  foreach f in array array[
    'add_owned_unit(text,text,text,integer,bigint)', 'list_unit_for_leasing(uuid)',
    'create_visitor_pass(uuid,text,text,public.pass_kind,timestamptz,timestamptz)', 'cancel_visitor_pass(uuid)',
    'decide_gate_event(uuid,boolean)', 'verify_gate_pass(uuid,text,text)', 'advance_repair(uuid,uuid)',
    'advance_application(uuid)', 'create_order(uuid,text)', 'match_payment(uuid,uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- --------------------------------------------------------------------- storage
insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('listing-photos', 'listing-photos', true) on conflict (id) do nothing;

create policy "documents: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "listing photos: seller uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -------------------------------------------------------------------- realtime
-- Lets the tenant app hear about gate arrivals the moment staff log them.
alter publication supabase_realtime add table public.gate_events;
