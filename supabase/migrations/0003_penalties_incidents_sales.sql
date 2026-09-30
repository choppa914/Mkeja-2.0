-- =============================================================================
-- MKeja, migration 3
--
-- Three additions, sharing one idea: every charge and every complaint carries
-- the evidence behind it, so nobody has to take the estate's word for it.
--
--   1. Penalties. A monthly bill can now hold more than one line. A penalty is
--      a line with a rule snapshot and a list of facts attached, and it shows up
--      on the tenant's invoice document exactly as it was worked out.
--   2. Incidents. Residents report noise, parking, security and the rest, with
--      photos, and follow the estate's answer. Caretakers are a new role, and
--      residents can message them directly.
--   3. Sales. The operator sells homes as well as letting them: properties,
--      a deal pipeline, booking fees, deposits and the balance, all billed
--      through the same invoices and M-Pesa flow as rent.
--
-- Security model is unchanged: RLS on every table, no client writes to money or
-- status columns, and every transition goes through a SECURITY DEFINER function
-- that checks who is calling.
-- =============================================================================

-- ----------------------------------------------------------------------- enums
create type public.penalty_reason as enum (
  'late_rent', 'late_service_charge', 'bounced_payment', 'noise', 'damage',
  'parking', 'waste', 'unauthorised_pet', 'other'
);
create type public.penalty_status   as enum ('charged', 'disputed', 'waived', 'upheld');
create type public.penalty_mode     as enum ('flat', 'percent', 'per_day');
create type public.incident_kind    as enum (
  'noise', 'parking', 'security', 'waste', 'water', 'power', 'pets',
  'harassment', 'vandalism', 'common_area', 'other'
);
create type public.incident_status  as enum ('reported', 'acknowledged', 'investigating', 'resolved', 'dismissed');
create type public.severity         as enum ('low', 'medium', 'high');
create type public.thread_status    as enum ('open', 'answered', 'closed');
create type public.property_kind    as enum ('apartment', 'maisonette', 'townhouse', 'bungalow', 'plot', 'commercial');
create type public.sale_stage       as enum (
  'enquiry', 'viewing', 'reserved', 'booking_paid', 'deposit_paid',
  'agreement', 'completed', 'cancelled'
);
create type public.lead_source      as enum ('walk_in', 'referral', 'online', 'agent', 'repeat_buyer');

-- --------------------------------------------------------------- invoice lines
-- An invoice used to be a single amount. It can now be itemised, which is what
-- makes a penalty legible: rent on one line, the penalty on the next, with the
-- facts behind it. `invoices.amount_kes` stays the total and is kept in step by
-- a trigger, so older single-amount invoices and every payment path still work.
create table public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  kind        text not null check (kind in (
                'rent', 'service_charge', 'utility', 'management_fee', 'order',
                'penalty', 'booking_fee', 'deposit', 'sale_balance', 'credit', 'fee')),
  description text not null check (char_length(description) between 1 and 200),
  amount_kes  integer not null,                       -- negative for a credit
  penalty_id  uuid,                                   -- set below, after penalties exists
  evidence    jsonb,                                  -- what this line is based on
  sort        integer not null default 10,
  created_at  timestamptz not null default now()
);
create index on public.invoice_lines (invoice_id, sort);

-- ------------------------------------------------------------- penalty rules
-- The estate writes its rules down once. Every penalty then quotes the rule it
-- came from, so the tenant sees the same numbers the office used.
create table public.penalty_rules (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  estate_id   uuid references public.estates (id) on delete cascade,  -- null: applies to the whole org
  reason      public.penalty_reason not null,
  label       text not null,
  detail      text,                                   -- the wording residents see
  mode        public.penalty_mode not null,
  amount_kes  integer check (amount_kes >= 0),        -- flat, or per day
  percent     numeric(5, 2) check (percent > 0 and percent <= 100),
  grace_days  integer not null default 0 check (grace_days between 0 and 60),
  cap_kes     integer check (cap_kes > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  check (case mode when 'percent' then percent is not null else amount_kes is not null end)
);
create unique index penalty_rules_one_active on public.penalty_rules (org_id, coalesce(estate_id, '00000000-0000-0000-0000-000000000000'::uuid), reason) where active;

-- -------------------------------------------------------------------- penalties
-- `evidence` is the whole point of this table. Shape:
--   { rule:     { label, mode, graceDays, amountKes, percent, capKes },
--     facts:    [ { label, value }, ... ],        -- what was checked
--     computed: "5 days late x KES 500 a day",    -- how the amount was reached
--     sources:  [ { kind, id, label } ],          -- invoices, repairs, photos
--     raisedBy: "Automatic, from the estate late-payment rule",
--     dispute:  { at, reason, paths } }           -- added if the tenant disputes
create table public.penalties (
  id                uuid primary key default gen_random_uuid(),
  unit_id           uuid not null references public.units (id) on delete cascade,
  payer_id          uuid references public.profiles (id) on delete set null,
  rule_id           uuid references public.penalty_rules (id) on delete set null,
  reason            public.penalty_reason not null,
  status            public.penalty_status not null default 'charged',
  amount_kes        integer not null check (amount_kes > 0),
  base_kes          integer check (base_kes >= 0),    -- what a percentage was taken of
  days_late         integer check (days_late >= 0),
  invoice_id        uuid references public.invoices (id) on delete set null,   -- billed on this invoice
  source_invoice_id uuid references public.invoices (id) on delete set null,   -- the bill that was late
  incident_id       uuid,                              -- set below, after incidents exists
  evidence          jsonb not null default '{}',
  evidence_paths    text[] not null default '{}',
  note              text,
  raised_by         uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  resolved_by       uuid references public.profiles (id) on delete set null,
  resolved_at       timestamptz,
  resolution        text
);
create index on public.penalties (unit_id, created_at desc);
create index on public.penalties (payer_id, status);
create index on public.penalties (invoice_id);
create unique index penalties_one_per_late_bill on public.penalties (source_invoice_id, reason)
  where source_invoice_id is not null and status <> 'waived';

alter table public.invoice_lines
  add constraint invoice_lines_penalty_fk foreign key (penalty_id) references public.penalties (id) on delete cascade;

-- -------------------------------------------------------------------- incidents
create table public.incidents (
  id            uuid primary key default gen_random_uuid(),
  estate_id     uuid references public.estates (id) on delete cascade,
  unit_id       uuid references public.units (id) on delete set null,   -- the reporter's home
  reporter_id   uuid references public.profiles (id) on delete set null,
  anonymous     boolean not null default false,       -- the estate office hides the name in the app
  kind          public.incident_kind not null,
  severity      public.severity not null default 'low',
  title         text not null check (char_length(title) between 3 and 120),
  description   text not null check (char_length(description) between 3 and 4000),
  location      text,                                  -- "block C stairwell", "parking bay 14"
  about_unit    text,                                  -- the home complained about, if known
  happened_at   timestamptz not null default now(),
  recurring     boolean not null default false,
  photo_paths   text[] not null default '{}',
  status        public.incident_status not null default 'reported',
  assigned_to   uuid references public.profiles (id) on delete set null,
  resolution    text,
  penalty_id    uuid references public.penalties (id) on delete set null,  -- if it ended in a charge
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.incidents (estate_id, status, created_at desc);
create index on public.incidents (reporter_id, created_at desc);

alter table public.penalties
  add constraint penalties_incident_fk foreign key (incident_id) references public.incidents (id) on delete set null;

create table public.incident_updates (
  id          uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents (id) on delete cascade,
  author_id   uuid references public.profiles (id) on delete set null,
  author_role text not null check (author_role in ('resident', 'caretaker', 'operator')),
  body        text not null check (char_length(body) between 1 and 2000),
  status_to   public.incident_status,
  internal    boolean not null default false,          -- staff notes the reporter never sees
  photo_paths text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index on public.incident_updates (incident_id, created_at);

-- ------------------------------------------------------------------ caretakers
create table public.caretakers (
  id         uuid primary key default gen_random_uuid(),
  estate_id  uuid not null references public.estates (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,   -- set when they sign in
  name       text not null,
  title      text not null default 'Caretaker',
  phone      text,
  whatsapp   text,
  hours      text not null default 'Monday to Saturday, 7 AM to 7 PM',
  is_primary boolean not null default false,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.caretakers (estate_id) where active;
create index on public.caretakers (profile_id);

create table public.caretaker_threads (
  id            uuid primary key default gen_random_uuid(),
  estate_id     uuid not null references public.estates (id) on delete cascade,
  unit_id       uuid not null references public.units (id) on delete cascade,
  resident_id   uuid not null references public.profiles (id) on delete cascade,
  caretaker_id  uuid references public.caretakers (id) on delete set null,
  topic         text not null default 'general',
  subject       text not null check (char_length(subject) between 2 and 120),
  status        public.thread_status not null default 'open',
  urgent        boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index on public.caretaker_threads (resident_id, last_message_at desc);
create index on public.caretaker_threads (estate_id, status, last_message_at desc);

create table public.caretaker_messages (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references public.caretaker_threads (id) on delete cascade,
  author_id   uuid references public.profiles (id) on delete set null,
  author_role text not null check (author_role in ('resident', 'caretaker', 'operator')),
  author_name text not null default '',
  body        text not null check (char_length(body) between 1 and 2000),
  photo_paths text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index on public.caretaker_messages (thread_id, created_at);

-- ----------------------------------------------------------------------- sales
-- The operator lets homes and sells them. A sale is a property, a deal moving
-- through stages, and bills: booking fee, deposit, balance. The bills are plain
-- invoices, so M-Pesa, eTIMS and payment matching all work unchanged.
create table public.sale_properties (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.orgs (id) on delete cascade,
  estate_id       uuid references public.estates (id) on delete set null,
  unit_id         uuid references public.units (id) on delete set null,
  name            text not null check (char_length(name) between 2 and 120),
  kind            public.property_kind not null default 'apartment',
  beds            text not null default '2 bed',
  baths           integer check (baths between 0 and 10),
  size_sqm        integer check (size_sqm > 0),
  area            text not null default '',
  price_kes       bigint not null check (price_kes > 0),
  booking_fee_kes integer not null default 0 check (booking_fee_kes >= 0),
  deposit_pct     numeric(5, 2) not null default 10 check (deposit_pct > 0 and deposit_pct <= 100),
  features        text[] not null default '{}',
  photo_paths     text[] not null default '{}',
  status          public.listing_status not null default 'live',
  handover_on     date,
  created_at      timestamptz not null default now()
);
create index on public.sale_properties (org_id, status);

create table public.deals (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.orgs (id) on delete cascade,
  property_id     uuid not null references public.sale_properties (id) on delete cascade,
  agent_id        uuid references public.profiles (id) on delete set null,
  buyer_id        uuid references public.profiles (id) on delete set null,   -- set if the buyer has an account
  buyer_name      text not null check (char_length(buyer_name) between 2 and 120),
  buyer_phone     text,
  buyer_email     text,
  source          public.lead_source not null default 'online',
  stage           public.sale_stage not null default 'enquiry',
  price_kes       bigint not null check (price_kes > 0),
  booking_fee_kes integer not null default 0 check (booking_fee_kes >= 0),
  deposit_kes     bigint not null default 0 check (deposit_kes >= 0),
  commission_pct  numeric(5, 2) not null default 1.5 check (commission_pct >= 0 and commission_pct <= 20),
  expected_close  date,
  note            text,
  lost_reason     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.deals (org_id, stage, updated_at desc);
create index on public.deals (property_id);
create unique index deals_one_live_per_property on public.deals (property_id)
  where stage in ('reserved', 'booking_paid', 'deposit_paid', 'agreement');

create table public.deal_events (
  id         uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references public.deals (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  kind       text not null check (kind in ('note', 'stage', 'bill', 'payment', 'viewing')),
  body       text not null,
  created_at timestamptz not null default now()
);
create index on public.deal_events (deal_id, created_at desc);

-- Sales bills hang off a deal, rent bills off a unit. Both are invoices.
alter table public.invoices add column deal_id uuid references public.deals (id) on delete set null;
create index on public.invoices (deal_id) where deal_id is not null;

create trigger incidents_touch before update on public.incidents
  for each row execute function public.touch_updated_at();
create trigger deals_touch     before update on public.deals
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------- invoice total in step
-- Itemised invoices keep their total honest. Single-amount invoices have no
-- lines, so nothing here touches them.
create or replace function public.sync_invoice_total() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_invoice uuid; v_total integer;
begin
  v_invoice := coalesce(new.invoice_id, old.invoice_id);
  select coalesce(sum(amount_kes), 0) into v_total from public.invoice_lines where invoice_id = v_invoice;
  -- A total of zero means every line was removed; the caller voids the invoice.
  if v_total > 0 then
    update public.invoices set amount_kes = v_total where id = v_invoice and amount_kes <> v_total;
  end if;
  return null;
end $$;
create trigger invoice_lines_total after insert or update or delete on public.invoice_lines
  for each row execute function public.sync_invoice_total();

-- Turns a single-amount invoice into an itemised one before anything is added
-- to it, so the original charge is never lost when the total is recomputed.
create or replace function public.ensure_invoice_lines(p_invoice uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i public.invoices;
begin
  if exists (select 1 from public.invoice_lines where invoice_id = p_invoice) then return; end if;
  select * into i from public.invoices where id = p_invoice;
  if not found then return; end if;
  insert into public.invoice_lines (invoice_id, kind, description, amount_kes, sort)
  values (p_invoice, i.kind::text, i.description, i.amount_kes, 0);
end $$;

-- --------------------------------------------------------------- access helpers
create or replace function public.caretakes_estate(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.caretakers c
    where c.estate_id = e and c.profile_id = auth.uid() and c.active
  );
$$;

create or replace function public.caretakes_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.units x
    join public.caretakers c on c.estate_id = x.estate_id
    where x.id = u and c.profile_id = auth.uid() and c.active
  );
$$;

-- Caretakers can see the homes in their estate, so they can answer residents.
create or replace function public.can_see_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.rents_unit(u) or public.owns_unit(u) or public.operates_unit(u) or public.caretakes_unit(u);
$$;

-- Estate staff: the operator who runs it, or a caretaker posted to it.
create or replace function public.staffs_estate(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.caretakes_estate(e)
      or exists (select 1 from public.estates x where x.id = e and x.org_id = public.my_org());
$$;

create or replace function public.staffs_unit(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.operates_unit(u) or public.caretakes_unit(u);
$$;

-- The rule that applies to a home: the estate's own if it has one, else the org's.
create or replace function public.penalty_rule_for(p_unit uuid, p_reason public.penalty_reason)
returns public.penalty_rules language sql stable security definer set search_path = public as $$
  select r.*
    from public.units u
    join public.estates e on e.id = u.estate_id
    join public.penalty_rules r on r.org_id = e.org_id and (r.estate_id is null or r.estate_id = e.id)
   where u.id = p_unit and r.reason = p_reason and r.active
   order by (r.estate_id is not null) desc
   limit 1;
$$;

-- What a rule comes to. `p_days` is days past the due date; the grace period is
-- taken off inside per-day rules, and checked by the caller for the others.
create or replace function public.penalty_amount(r public.penalty_rules, p_base integer, p_days integer)
returns integer language sql immutable as $$
  select greatest(0, least(
    coalesce(r.cap_kes, 2147483647),
    case r.mode
      when 'flat'    then r.amount_kes
      when 'percent' then round(coalesce(p_base, 0) * r.percent / 100.0)::integer
      when 'per_day' then r.amount_kes * greatest(0, coalesce(p_days, 0) - r.grace_days)
    end
  ));
$$;

-- ------------------------------------------------------------------------- RLS
alter table public.invoice_lines      enable row level security;
alter table public.penalty_rules      enable row level security;
alter table public.penalties          enable row level security;
alter table public.incidents          enable row level security;
alter table public.incident_updates   enable row level security;
alter table public.caretakers         enable row level security;
alter table public.caretaker_threads  enable row level security;
alter table public.caretaker_messages enable row level security;
alter table public.sale_properties    enable row level security;
alter table public.deals              enable row level security;
alter table public.deal_events        enable row level security;

-- Lines follow their invoice: whoever may read the bill may read what it is made of.
create policy invoice_lines_read on public.invoice_lines for select to authenticated using (
  exists (
    select 1 from public.invoices i
    where i.id = invoice_lines.invoice_id
      and (i.payer_id = (select auth.uid())
           or (i.unit_id is not null and (public.owns_unit(i.unit_id) or public.operates_unit(i.unit_id)))
           or (i.deal_id is not null and exists (select 1 from public.deals d where d.id = i.deal_id and d.org_id = public.my_org())))
  )
);

-- Residents read the rules they are held to; staff read their own estate's.
create policy penalty_rules_read on public.penalty_rules for select to authenticated using (
  org_id = public.my_org()
  or (estate_id is not null and public.caretakes_estate(estate_id))
  or exists (
    select 1 from public.units u join public.estates e on e.id = u.estate_id
    where e.org_id = penalty_rules.org_id
      and (estate_id is null or estate_id = e.id)
      and (public.rents_unit(u.id) or public.owns_unit(u.id))
  )
);
create policy penalty_rules_write on public.penalty_rules for all to authenticated
  using (org_id = public.my_org()) with check (org_id = public.my_org());

-- A penalty is visible to the person charged, their landlord and estate staff.
create policy penalties_read on public.penalties for select to authenticated using (
  payer_id = (select auth.uid()) or public.can_see_unit(unit_id)
);

-- Residents see their own reports. Staff see everything in the estate.
create policy incidents_read on public.incidents for select to authenticated using (
  reporter_id = (select auth.uid())
  or (estate_id is not null and public.staffs_estate(estate_id))
  or (unit_id is not null and public.owns_unit(unit_id))
);
create policy incidents_report on public.incidents for insert to authenticated with check (
  reporter_id = (select auth.uid())
  and status = 'reported' and assigned_to is null and resolution is null and penalty_id is null
  and (unit_id is null or public.rents_unit(unit_id) or public.owns_unit(unit_id))
);

-- Internal staff notes stay internal.
create policy incident_updates_read on public.incident_updates for select to authenticated using (
  exists (
    select 1 from public.incidents i
    where i.id = incident_updates.incident_id
      and ((i.reporter_id = (select auth.uid()) and not incident_updates.internal)
           or (i.estate_id is not null and public.staffs_estate(i.estate_id)))
  )
);

-- Residents read the caretakers for their own estate; staff read their own row.
create policy caretakers_read on public.caretakers for select to authenticated using (
  public.staffs_estate(estate_id)
  or profile_id = (select auth.uid())
  or exists (
    select 1 from public.units u
    where u.estate_id = caretakers.estate_id and (public.rents_unit(u.id) or public.owns_unit(u.id))
  )
);
create policy caretakers_write on public.caretakers for all to authenticated
  using (exists (select 1 from public.estates e where e.id = caretakers.estate_id and e.org_id = public.my_org()))
  with check (exists (select 1 from public.estates e where e.id = caretakers.estate_id and e.org_id = public.my_org()));

create policy threads_read on public.caretaker_threads for select to authenticated using (
  resident_id = (select auth.uid()) or public.staffs_estate(estate_id)
);
create policy messages_read on public.caretaker_messages for select to authenticated using (
  exists (
    select 1 from public.caretaker_threads th
    where th.id = caretaker_messages.thread_id
      and (th.resident_id = (select auth.uid()) or public.staffs_estate(th.estate_id))
  )
);

-- Sales are the operator's own book. Caretakers and residents see none of it.
create policy sale_properties_read on public.sale_properties for select to authenticated using (org_id = public.my_org());
create policy sale_properties_write on public.sale_properties for all to authenticated
  using (org_id = public.my_org()) with check (org_id = public.my_org());
create policy deals_read on public.deals for select to authenticated using (
  org_id = public.my_org() or buyer_id = (select auth.uid())
);
create policy deal_events_read on public.deal_events for select to authenticated using (
  exists (select 1 from public.deals d where d.id = deal_events.deal_id and d.org_id = public.my_org())
);

-- A sale's bills hang off a deal rather than a home, so they need their own way
-- in: the operator whose book it is, and the buyer if they have an account.
create policy invoices_read_deal on public.invoices for select to authenticated using (
  deal_id is not null and exists (
    select 1 from public.deals d
    where d.id = invoices.deal_id and (d.org_id = public.my_org() or d.buyer_id = (select auth.uid()))
  )
);
create policy payments_read_deal on public.payments for select to authenticated using (
  exists (
    select 1 from public.invoices i join public.deals d on d.id = i.deal_id
    where i.id = payments.invoice_id and d.org_id = public.my_org()
  )
);

-- Caretakers work the people side of an estate, so they need the same reads a
-- resident-facing job requires: who lives there, who is at the gate, which
-- estate they are posted to. Money, leases and sales stay closed to them.
create policy profiles_read_caretaker on public.profiles for select to authenticated using (
  exists (
    select 1 from public.leases l
    where l.tenant_id = profiles.id and l.active and public.caretakes_unit(l.unit_id)
  )
);
create policy estates_read_caretaker on public.estates for select to authenticated
  using (public.caretakes_estate(id));
create policy gate_read_caretaker on public.gate_events for select to authenticated
  using (public.caretakes_unit(unit_id));

-- ------------------------------------------------------------- guarded actions

-- ---------------------------------------------------------------- penalties
-- Charges a penalty and puts it on a bill. If the home has an open bill for
-- this month the penalty joins it as a line, so the tenant pays once; otherwise
-- it becomes its own bill due in seven days.
create or replace function public.raise_penalty(
  p_unit    uuid,
  p_reason  public.penalty_reason,
  p_amount  integer default null,          -- null: work it out from the estate rule
  p_note    text default null,
  p_facts   jsonb default '[]',            -- [{label, value}], the evidence the office checked
  p_paths   text[] default '{}',           -- photos or documents backing it up
  p_source_invoice uuid default null,
  p_incident uuid default null
) returns json language plpgsql security definer set search_path = public as $$
declare
  u public.units; r public.penalty_rules; src public.invoices; inv public.invoices;
  v_payer uuid; v_amount integer; v_days integer := null; v_base integer := null;
  v_evidence jsonb; v_computed text; v_penalty uuid; v_period date := date_trunc('month', current_date)::date;
begin
  select * into u from public.units where id = p_unit;
  if not found or not public.operates_unit(p_unit) then
    raise exception 'Only the estate operator can charge a penalty on this home' using errcode = '42501';
  end if;

  select l.tenant_id into v_payer from public.leases l where l.unit_id = p_unit and l.active limit 1;
  v_payer := coalesce(v_payer, u.owner_id);
  if v_payer is null then
    raise exception 'There is nobody to charge: this home has no tenant and no owner on file' using errcode = '22023';
  end if;

  r := public.penalty_rule_for(p_unit, p_reason);
  if p_source_invoice is not null then
    select * into src from public.invoices where id = p_source_invoice;
    if src.id is not null then
      v_base := src.amount_kes;
      v_days := greatest(0, current_date - src.due_on);
    end if;
  end if;

  v_amount := coalesce(p_amount, case when r.id is null then null else public.penalty_amount(r, v_base, v_days) end);
  if v_amount is null or v_amount <= 0 then
    raise exception 'Set an amount, or add a penalty rule for this reason first' using errcode = '22023';
  end if;

  v_computed := case
    when p_amount is not null then 'Set by the estate office'
    when r.mode = 'flat'    then format('%s, a flat charge', r.label)
    when r.mode = 'percent' then format('%s%% of %s', r.percent, 'KES ' || to_char(v_base, 'FM999,999,999'))
    else format('%s days past the %s-day grace period x KES %s a day', v_days, r.grace_days, to_char(r.amount_kes, 'FM999,999'))
  end;

  v_evidence := jsonb_build_object(
    'rule', case when r.id is null then null else jsonb_build_object(
      'label', r.label, 'detail', r.detail, 'mode', r.mode::text,
      'graceDays', r.grace_days, 'amountKes', r.amount_kes, 'percent', r.percent, 'capKes', r.cap_kes) end,
    'facts', coalesce(p_facts, '[]'::jsonb),
    'computed', v_computed,
    'sources', case when src.id is null then '[]'::jsonb else jsonb_build_array(
      jsonb_build_object('kind', 'invoice', 'id', src.id, 'label', src.description)) end,
    'raisedBy', 'The estate office',
    'raisedOn', to_char(current_date, 'DD Mon YYYY')
  );

  -- Somewhere to put it: this month's open bill for the home, else a new one.
  select * into inv from public.invoices
   where unit_id = p_unit and payer_id = v_payer and status in ('unpaid', 'pending')
     and (period = v_period or period is null)
   order by (kind = 'rent') desc, due_on nulls last
   limit 1;

  if inv.id is null then
    insert into public.invoices (unit_id, payer_id, kind, period, description, amount_kes, due_on, status)
    values (p_unit, v_payer, 'penalty', v_period,
            format('Penalty, %s', replace(p_reason::text, '_', ' ')), v_amount,
            current_date + 7, 'unpaid')
    returning * into inv;
  else
    perform public.ensure_invoice_lines(inv.id);
  end if;

  insert into public.penalties (
    unit_id, payer_id, rule_id, reason, amount_kes, base_kes, days_late,
    invoice_id, source_invoice_id, incident_id, evidence, evidence_paths, note, raised_by)
  values (p_unit, v_payer, r.id, p_reason, v_amount, v_base, v_days,
          inv.id, p_source_invoice, p_incident, v_evidence, coalesce(p_paths, '{}'), p_note, auth.uid())
  returning id into v_penalty;

  insert into public.invoice_lines (invoice_id, kind, description, amount_kes, penalty_id, evidence, sort)
  values (inv.id, 'penalty',
          coalesce(nullif(p_note, ''), coalesce(r.label, format('Penalty, %s', replace(p_reason::text, '_', ' ')))),
          v_amount, v_penalty, v_evidence, 50);

  if p_incident is not null then
    update public.incidents set penalty_id = v_penalty where id = p_incident and public.staffs_estate(estate_id);
  end if;

  return json_build_object('penalty_id', v_penalty, 'invoice_id', inv.id, 'amount_kes', v_amount,
                           'invoice_total_kes', (select amount_kes from public.invoices where id = inv.id));
end $$;

-- Drops a penalty. If the bill is already paid the money comes back as a credit
-- on the next open bill, so the ledger still adds up.
create or replace function public.waive_penalty(p_penalty uuid, p_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare pen public.penalties; inv public.invoices; nxt public.invoices; v_credit boolean := false;
begin
  select * into pen from public.penalties where id = p_penalty for update;
  if not found or not public.operates_unit(pen.unit_id) then
    raise exception 'Only the estate operator can waive a penalty' using errcode = '42501';
  end if;
  if pen.status = 'waived' then
    raise exception 'This penalty is already waived' using errcode = '22023';
  end if;
  if coalesce(char_length(trim(p_reason)), 0) < 3 then
    raise exception 'Say why it is being waived: the tenant sees this on the invoice' using errcode = '22023';
  end if;

  select * into inv from public.invoices where id = pen.invoice_id;
  if inv.status = 'paid' then
    select * into nxt from public.invoices
     where payer_id = pen.payer_id and status = 'unpaid' and id <> inv.id
     order by due_on nulls last limit 1;
    if nxt.id is null then
      raise exception 'That penalty is already paid and there is no open bill to credit. Refund it outside the app, then note it here' using errcode = '22023';
    end if;
    perform public.ensure_invoice_lines(nxt.id);
    insert into public.invoice_lines (invoice_id, kind, description, amount_kes, penalty_id, evidence, sort)
    values (nxt.id, 'credit', format('Credit, penalty waived: %s', p_reason), -pen.amount_kes, pen.id,
            jsonb_build_object('facts', jsonb_build_array(
              jsonb_build_object('label', 'Penalty waived', 'value', 'KES ' || to_char(pen.amount_kes, 'FM999,999')),
              jsonb_build_object('label', 'Reason', 'value', p_reason))), 60);
    v_credit := true;
  else
    delete from public.invoice_lines where penalty_id = pen.id and kind = 'penalty';
    -- Nothing left on the bill: void it rather than leave a zero invoice standing.
    if not exists (select 1 from public.invoice_lines where invoice_id = inv.id) and inv.kind = 'penalty' then
      update public.invoices set status = 'void' where id = inv.id;
    end if;
  end if;

  update public.penalties
     set status = 'waived', resolved_by = auth.uid(), resolved_at = now(), resolution = p_reason,
         evidence = evidence || jsonb_build_object('waiver', jsonb_build_object(
           'at', to_char(now(), 'DD Mon YYYY'), 'reason', p_reason, 'credited', v_credit))
   where id = pen.id;

  return json_build_object('penalty_id', pen.id, 'credited', v_credit,
                           'invoice_total_kes', (select amount_kes from public.invoices where id = inv.id));
end $$;

-- The tenant's side of the same record: their reason, and any photo they add.
create or replace function public.dispute_penalty(p_penalty uuid, p_reason text, p_paths text[] default '{}')
returns public.penalties language plpgsql security definer set search_path = public as $$
declare pen public.penalties;
begin
  select * into pen from public.penalties where id = p_penalty for update;
  if not found or (pen.payer_id <> auth.uid() and not public.rents_unit(pen.unit_id)) then
    raise exception 'You can only dispute a penalty charged to you' using errcode = '42501';
  end if;
  if pen.status <> 'charged' then
    raise exception 'This penalty has already been looked at' using errcode = '22023';
  end if;
  if coalesce(char_length(trim(p_reason)), 0) < 10 then
    raise exception 'Tell the office what is wrong, in a sentence or two' using errcode = '22023';
  end if;
  update public.penalties
     set status = 'disputed',
         evidence = evidence || jsonb_build_object('dispute', jsonb_build_object(
           'at', to_char(now(), 'DD Mon YYYY'), 'reason', p_reason, 'paths', to_jsonb(coalesce(p_paths, '{}'::text[]))))
   where id = pen.id
  returning * into pen;
  return pen;
end $$;

-- The office answers a dispute: waived (use waive_penalty) or upheld, with a reason.
create or replace function public.uphold_penalty(p_penalty uuid, p_reason text)
returns public.penalties language plpgsql security definer set search_path = public as $$
declare pen public.penalties;
begin
  select * into pen from public.penalties where id = p_penalty for update;
  if not found or not public.operates_unit(pen.unit_id) then
    raise exception 'Only the estate operator can answer a dispute' using errcode = '42501';
  end if;
  if pen.status <> 'disputed' then
    raise exception 'That penalty is not under dispute' using errcode = '22023';
  end if;
  update public.penalties
     set status = 'upheld', resolved_by = auth.uid(), resolved_at = now(), resolution = p_reason,
         evidence = evidence || jsonb_build_object('answer', jsonb_build_object(
           'at', to_char(now(), 'DD Mon YYYY'), 'outcome', 'upheld', 'reason', p_reason))
   where id = pen.id
  returning * into pen;
  return pen;
end $$;

-- Runs from the daily job, as the service role. Charges late-payment penalties
-- for every bill past its grace period that has not been charged yet.
create or replace function public.apply_late_penalties()
returns json language plpgsql security definer set search_path = public as $$
declare i record; r public.penalty_rules; v_days integer; v_amount integer; v_charged integer := 0; v_total integer := 0;
begin
  for i in
    select inv.id, inv.unit_id, inv.payer_id, inv.kind, inv.description, inv.amount_kes, inv.due_on
      from public.invoices inv
     where inv.status = 'unpaid' and inv.unit_id is not null and inv.due_on is not null
       and inv.due_on < current_date
       and inv.kind in ('rent', 'service_charge')
       and not exists (
         select 1 from public.penalties p
          where p.source_invoice_id = inv.id and p.status <> 'waived'
            and p.reason = (case inv.kind when 'rent' then 'late_rent' else 'late_service_charge' end)::public.penalty_reason)
  loop
    r := public.penalty_rule_for(
      i.unit_id,
      (case i.kind when 'rent' then 'late_rent' else 'late_service_charge' end)::public.penalty_reason);
    if r.id is null then continue; end if;

    v_days := current_date - i.due_on;
    if v_days <= r.grace_days then continue; end if;
    v_amount := public.penalty_amount(r, i.amount_kes, v_days);
    if v_amount <= 0 then continue; end if;

    perform public.ensure_invoice_lines(i.id);

    with p as (
      insert into public.penalties (
        unit_id, payer_id, rule_id, reason, amount_kes, base_kes, days_late,
        invoice_id, source_invoice_id, evidence, note)
      values (
        i.unit_id, i.payer_id, r.id,
        (case i.kind when 'rent' then 'late_rent' else 'late_service_charge' end)::public.penalty_reason,
        v_amount, i.amount_kes, v_days, i.id, i.id,
        jsonb_build_object(
          'rule', jsonb_build_object('label', r.label, 'detail', r.detail, 'mode', r.mode::text,
                                     'graceDays', r.grace_days, 'amountKes', r.amount_kes,
                                     'percent', r.percent, 'capKes', r.cap_kes),
          'facts', jsonb_build_array(
            jsonb_build_object('label', 'Bill', 'value', i.description),
            jsonb_build_object('label', 'Amount', 'value', 'KES ' || to_char(i.amount_kes, 'FM999,999,999')),
            jsonb_build_object('label', 'Was due on', 'value', to_char(i.due_on, 'DD Mon YYYY')),
            jsonb_build_object('label', 'Grace period', 'value', r.grace_days || ' days'),
            jsonb_build_object('label', 'Still unpaid on', 'value', to_char(current_date, 'DD Mon YYYY')),
            jsonb_build_object('label', 'Days late', 'value', v_days::text)),
          'computed', case r.mode
            when 'flat'    then format('%s, a flat charge', r.label)
            when 'percent' then format('%s%% of KES %s', r.percent, to_char(i.amount_kes, 'FM999,999,999'))
            else format('%s days past the %s-day grace period x KES %s a day',
                        v_days - r.grace_days, r.grace_days, to_char(r.amount_kes, 'FM999,999')) end,
          'sources', jsonb_build_array(jsonb_build_object('kind', 'invoice', 'id', i.id, 'label', i.description)),
          'raisedBy', 'Automatic, from the estate late-payment rule',
          'raisedOn', to_char(current_date, 'DD Mon YYYY')),
        format('%s, %s days late', r.label, v_days))
      returning id, amount_kes, evidence)
    insert into public.invoice_lines (invoice_id, kind, description, amount_kes, penalty_id, evidence, sort)
    select i.id, 'penalty', format('%s (%s days late)', r.label, v_days), p.amount_kes, p.id, p.evidence, 50 from p;

    v_charged := v_charged + 1;
    v_total := v_total + v_amount;
  end loop;
  return json_build_object('charged', v_charged, 'total_kes', v_total);
end $$;

-- Caretakers move repairs along on their own estate: it is their job, and the
-- stage machine still refuses anything out of order. 0001 allowed the operator
-- only, so this widens the check without changing the rest.
create or replace function public.advance_repair(p_repair uuid, p_vendor uuid default null)
returns public.repairs language plpgsql security definer set search_path = public as $$
declare r public.repairs;
begin
  select * into r from public.repairs where id = p_repair for update;
  if not found or not public.staffs_unit(r.unit_id) then
    raise exception 'Only estate staff can update this repair' using errcode = '42501';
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

-- ---------------------------------------------------------------- incidents
-- A resident reports something. The estate is worked out from their home, so a
-- report always lands with the right office.
create or replace function public.report_incident(
  p_unit        uuid,
  p_kind        public.incident_kind,
  p_title       text,
  p_description text,
  p_severity    public.severity default 'low',
  p_location    text default null,
  p_about_unit  text default null,
  p_happened_at timestamptz default now(),
  p_recurring   boolean default false,
  p_anonymous   boolean default false,
  p_paths       text[] default '{}'
) returns public.incidents language plpgsql security definer set search_path = public as $$
declare inc public.incidents; v_estate uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to report something' using errcode = '42501';
  end if;
  if not (public.rents_unit(p_unit) or public.owns_unit(p_unit)) then
    raise exception 'You can only report something for your own home' using errcode = '42501';
  end if;
  select estate_id into v_estate from public.units where id = p_unit;
  if p_happened_at > now() + interval '1 hour' then
    raise exception 'Pick a time that has already happened' using errcode = '22023';
  end if;

  insert into public.incidents (
    estate_id, unit_id, reporter_id, anonymous, kind, severity, title, description,
    location, about_unit, happened_at, recurring, photo_paths)
  values (v_estate, p_unit, auth.uid(), coalesce(p_anonymous, false), p_kind, coalesce(p_severity, 'low'),
          p_title, p_description, nullif(trim(coalesce(p_location, '')), ''),
          nullif(trim(coalesce(p_about_unit, '')), ''), p_happened_at, coalesce(p_recurring, false),
          coalesce(p_paths, '{}'))
  returning * into inc;

  insert into public.incident_updates (incident_id, author_id, author_role, body)
  values (inc.id, auth.uid(), 'resident', 'Reported through the app.');
  return inc;
end $$;

-- Staff move a report along. Caretakers can do everything except dismiss it.
create or replace function public.set_incident_status(
  p_incident uuid,
  p_status   public.incident_status,
  p_note     text default null,
  p_assign   uuid default null
) returns public.incidents language plpgsql security definer set search_path = public as $$
declare inc public.incidents; v_role text;
begin
  select * into inc from public.incidents where id = p_incident for update;
  if not found then
    raise exception 'That report no longer exists' using errcode = '22023';
  end if;
  if inc.estate_id is not null and public.caretakes_estate(inc.estate_id) then
    v_role := 'caretaker';
  elsif inc.estate_id is not null and exists (select 1 from public.estates e where e.id = inc.estate_id and e.org_id = public.my_org()) then
    v_role := 'operator';
  else
    raise exception 'Only estate staff can update a report' using errcode = '42501';
  end if;
  if p_status = 'dismissed' and v_role <> 'operator' then
    raise exception 'Only the estate office can dismiss a report' using errcode = '42501';
  end if;
  if inc.status in ('resolved', 'dismissed') and p_status <> inc.status then
    raise exception 'That report is closed. Reopen it from the office if it happens again' using errcode = '22023';
  end if;
  if p_status in ('resolved', 'dismissed') and coalesce(char_length(trim(coalesce(p_note, ''))), 0) < 3 then
    raise exception 'Say what was done: the resident sees this' using errcode = '22023';
  end if;

  update public.incidents
     set status = p_status,
         assigned_to = coalesce(p_assign, assigned_to),
         resolution = case when p_status in ('resolved', 'dismissed') then p_note else resolution end
   where id = p_incident
  returning * into inc;

  insert into public.incident_updates (incident_id, author_id, author_role, body, status_to)
  values (p_incident, auth.uid(), v_role,
          coalesce(nullif(trim(coalesce(p_note, '')), ''), format('Marked %s.', replace(p_status::text, '_', ' '))),
          p_status);
  return inc;
end $$;

-- A note on a report. The resident's notes are always visible; staff can mark
-- theirs internal.
create or replace function public.add_incident_update(p_incident uuid, p_body text, p_internal boolean default false, p_paths text[] default '{}')
returns public.incident_updates language plpgsql security definer set search_path = public as $$
declare inc public.incidents; up public.incident_updates; v_role text;
begin
  select * into inc from public.incidents where id = p_incident;
  if not found then
    raise exception 'That report no longer exists' using errcode = '22023';
  end if;
  if inc.reporter_id = auth.uid() then
    v_role := 'resident';
  elsif inc.estate_id is not null and public.caretakes_estate(inc.estate_id) then
    v_role := 'caretaker';
  elsif inc.estate_id is not null and exists (select 1 from public.estates e where e.id = inc.estate_id and e.org_id = public.my_org()) then
    v_role := 'operator';
  else
    raise exception 'You cannot add to this report' using errcode = '42501';
  end if;

  insert into public.incident_updates (incident_id, author_id, author_role, body, internal, photo_paths)
  values (p_incident, auth.uid(), v_role, p_body,
          case when v_role = 'resident' then false else coalesce(p_internal, false) end,
          coalesce(p_paths, '{}'))
  returning * into up;
  update public.incidents set updated_at = now() where id = p_incident;
  return up;
end $$;

-- ------------------------------------------------------- contacting a caretaker
create or replace function public.open_caretaker_thread(
  p_unit uuid, p_subject text, p_body text, p_topic text default 'general', p_urgent boolean default false
) returns json language plpgsql security definer set search_path = public as $$
declare v_estate uuid; v_caretaker uuid; v_thread uuid; v_name text;
begin
  if not (public.rents_unit(p_unit) or public.owns_unit(p_unit)) then
    raise exception 'You can only message the caretaker for your own home' using errcode = '42501';
  end if;
  select estate_id into v_estate from public.units where id = p_unit;
  if v_estate is null then
    raise exception 'This home is managed directly by its owner, so it has no estate caretaker' using errcode = '22023';
  end if;
  select id into v_caretaker from public.caretakers
   where estate_id = v_estate and active order by is_primary desc, created_at limit 1;
  select coalesce(nullif(full_name, ''), 'A resident') into v_name from public.profiles where id = auth.uid();

  insert into public.caretaker_threads (estate_id, unit_id, resident_id, caretaker_id, topic, subject, urgent)
  values (v_estate, p_unit, auth.uid(), v_caretaker, coalesce(nullif(trim(p_topic), ''), 'general'), p_subject, coalesce(p_urgent, false))
  returning id into v_thread;

  insert into public.caretaker_messages (thread_id, author_id, author_role, author_name, body)
  values (v_thread, auth.uid(), 'resident', v_name, p_body);
  return json_build_object('thread_id', v_thread, 'caretaker_id', v_caretaker);
end $$;

create or replace function public.post_caretaker_message(p_thread uuid, p_body text, p_paths text[] default '{}')
returns public.caretaker_messages language plpgsql security definer set search_path = public as $$
declare th public.caretaker_threads; msg public.caretaker_messages; v_role text; v_name text;
begin
  select * into th from public.caretaker_threads where id = p_thread for update;
  if not found then
    raise exception 'That conversation no longer exists' using errcode = '22023';
  end if;
  if th.resident_id = auth.uid() then
    v_role := 'resident';
  elsif public.caretakes_estate(th.estate_id) then
    v_role := 'caretaker';
  elsif exists (select 1 from public.estates e where e.id = th.estate_id and e.org_id = public.my_org()) then
    v_role := 'operator';
  else
    raise exception 'You are not part of this conversation' using errcode = '42501';
  end if;
  if th.status = 'closed' then
    raise exception 'This conversation is closed. Start a new one' using errcode = '22023';
  end if;
  select coalesce(nullif(full_name, ''), 'Estate staff') into v_name from public.profiles where id = auth.uid();

  insert into public.caretaker_messages (thread_id, author_id, author_role, author_name, body, photo_paths)
  values (p_thread, auth.uid(), v_role, v_name, p_body, coalesce(p_paths, '{}'))
  returning * into msg;

  update public.caretaker_threads
     set last_message_at = now(),
         status = case when v_role = 'resident' then 'open'::public.thread_status else 'answered'::public.thread_status end
   where id = p_thread;
  return msg;
end $$;

create or replace function public.close_caretaker_thread(p_thread uuid)
returns public.caretaker_threads language plpgsql security definer set search_path = public as $$
declare th public.caretaker_threads;
begin
  select * into th from public.caretaker_threads where id = p_thread for update;
  if not found or not (th.resident_id = auth.uid() or public.staffs_estate(th.estate_id)) then
    raise exception 'You are not part of this conversation' using errcode = '42501';
  end if;
  update public.caretaker_threads set status = 'closed' where id = p_thread returning * into th;
  return th;
end $$;

-- ------------------------------------------------------------- sales operations
create or replace function public.add_sale_property(
  p_name text, p_kind public.property_kind, p_beds text, p_price bigint,
  p_booking_fee integer default 0, p_deposit_pct numeric default 10,
  p_area text default '', p_estate uuid default null, p_size_sqm integer default null,
  p_handover date default null
) returns public.sale_properties language plpgsql security definer set search_path = public as $$
declare sp public.sale_properties; v_org uuid := public.my_org();
begin
  if v_org is null then
    raise exception 'Only the estate operator can add a property for sale' using errcode = '42501';
  end if;
  if p_estate is not null and not exists (select 1 from public.estates e where e.id = p_estate and e.org_id = v_org) then
    raise exception 'That estate is not one of yours' using errcode = '42501';
  end if;
  if p_booking_fee > p_price then
    raise exception 'The booking fee cannot be more than the price' using errcode = '22023';
  end if;
  insert into public.sale_properties (org_id, estate_id, name, kind, beds, price_kes, booking_fee_kes, deposit_pct, area, size_sqm, handover_on)
  values (v_org, p_estate, p_name, p_kind, p_beds, p_price, coalesce(p_booking_fee, 0), coalesce(p_deposit_pct, 10),
          coalesce(p_area, ''), p_size_sqm, p_handover)
  returning * into sp;
  return sp;
end $$;

-- Opens a deal on a property. Price, booking fee and deposit are copied from the
-- property so the paperwork and the pipeline cannot drift apart.
create or replace function public.create_deal(
  p_property uuid, p_buyer_name text, p_phone text default null, p_email text default null,
  p_source public.lead_source default 'online', p_note text default null, p_expected_close date default null
) returns public.deals language plpgsql security definer set search_path = public as $$
declare sp public.sale_properties; d public.deals; v_org uuid := public.my_org();
begin
  if v_org is null then
    raise exception 'Only the estate operator can open a deal' using errcode = '42501';
  end if;
  select * into sp from public.sale_properties where id = p_property and org_id = v_org for update;
  if not found then
    raise exception 'That property is not on your books' using errcode = '22023';
  end if;
  if sp.status = 'sold' then
    raise exception 'That property is already sold' using errcode = '22023';
  end if;
  insert into public.deals (org_id, property_id, agent_id, buyer_name, buyer_phone, buyer_email, source,
                            price_kes, booking_fee_kes, deposit_kes, expected_close, note)
  values (v_org, sp.id, auth.uid(), p_buyer_name, p_phone, p_email, coalesce(p_source, 'online'),
          sp.price_kes, sp.booking_fee_kes, round(sp.price_kes * sp.deposit_pct / 100.0), p_expected_close, p_note)
  returning * into d;
  insert into public.deal_events (deal_id, author_id, kind, body)
  values (d.id, auth.uid(), 'stage', format('Enquiry from %s opened on %s.', p_buyer_name, sp.name));
  return d;
end $$;

-- Moves a deal on one step. The two paid stages are not buttons: they are set by
-- money arriving, so the pipeline can never claim a payment that never came.
create or replace function public.advance_deal(p_deal uuid, p_note text default null)
returns public.deals language plpgsql security definer set search_path = public as $$
declare d public.deals; v_next public.sale_stage; v_paid bigint;
begin
  select * into d from public.deals where id = p_deal for update;
  if not found or d.org_id <> public.my_org() then
    raise exception 'That deal is not on your books' using errcode = '42501';
  end if;
  if d.stage in ('completed', 'cancelled') then
    raise exception 'This deal is closed' using errcode = '22023';
  end if;

  v_next := case d.stage
    when 'enquiry'      then 'viewing'
    when 'viewing'      then 'reserved'
    when 'reserved'     then 'booking_paid'
    when 'booking_paid' then 'deposit_paid'
    when 'deposit_paid' then 'agreement'
    when 'agreement'    then 'completed'
  end::public.sale_stage;

  if v_next is null then
    raise exception 'This deal has nowhere further to go' using errcode = '22023';
  end if;

  if v_next in ('booking_paid', 'deposit_paid') then
    select coalesce(sum(i.amount_kes), 0) into v_paid from public.invoices i
     where i.deal_id = d.id and i.status = 'paid'
       and i.kind = (case v_next when 'booking_paid' then 'booking_fee' else 'deposit' end)::public.invoice_kind;
    if v_paid = 0 then
      raise exception '%', case v_next
        when 'booking_paid' then 'Raise the booking fee and wait for it to be paid first'
        else 'Raise the deposit and wait for it to be paid first' end using errcode = '22023';
    end if;
  end if;

  if v_next = 'completed' then
    select coalesce(sum(i.amount_kes), 0) into v_paid from public.invoices i where i.deal_id = d.id and i.status = 'paid';
    if v_paid < d.price_kes then
      raise exception 'KES % of the price is still unpaid, so the sale cannot be completed', to_char(d.price_kes - v_paid, 'FM999,999,999') using errcode = '22023';
    end if;
  end if;

  update public.deals set stage = v_next where id = p_deal returning * into d;
  update public.sale_properties
     set status = case when v_next = 'completed' then 'sold'::public.listing_status
                       when v_next in ('reserved', 'booking_paid', 'deposit_paid', 'agreement') then 'reserved'::public.listing_status
                       else status end
   where id = d.property_id;

  insert into public.deal_events (deal_id, author_id, kind, body)
  values (p_deal, auth.uid(), 'stage',
          coalesce(nullif(trim(coalesce(p_note, '')), ''), format('Moved to %s.', replace(v_next::text, '_', ' '))));
  return d;
end $$;

create or replace function public.cancel_deal(p_deal uuid, p_reason text)
returns public.deals language plpgsql security definer set search_path = public as $$
declare d public.deals;
begin
  select * into d from public.deals where id = p_deal for update;
  if not found or d.org_id <> public.my_org() then
    raise exception 'That deal is not on your books' using errcode = '42501';
  end if;
  if d.stage = 'completed' then
    raise exception 'A completed sale cannot be cancelled here' using errcode = '22023';
  end if;
  update public.deals set stage = 'cancelled', lost_reason = p_reason where id = p_deal returning * into d;
  update public.invoices set status = 'void' where deal_id = p_deal and status in ('unpaid', 'pending');
  update public.sale_properties set status = 'live' where id = d.property_id and status = 'reserved';
  insert into public.deal_events (deal_id, author_id, kind, body) values (p_deal, auth.uid(), 'stage', format('Cancelled: %s', p_reason));
  return d;
end $$;

-- Bills a stage of the sale. Booking fee and deposit default to the agreed
-- figures; the balance is whatever is left after everything already paid.
create or replace function public.raise_deal_invoice(
  p_deal uuid, p_kind public.invoice_kind, p_amount bigint default null, p_due date default null
) returns json language plpgsql security definer set search_path = public as $$
declare d public.deals; sp public.sale_properties; v_amount bigint; v_paid bigint; v_invoice uuid; v_label text;
begin
  select * into d from public.deals where id = p_deal for update;
  if not found or d.org_id <> public.my_org() then
    raise exception 'That deal is not on your books' using errcode = '42501';
  end if;
  if p_kind not in ('booking_fee', 'deposit', 'sale_balance') then
    raise exception 'A sale is billed as a booking fee, a deposit or the balance' using errcode = '22023';
  end if;
  if d.stage in ('completed', 'cancelled') then
    raise exception 'This deal is closed' using errcode = '22023';
  end if;
  if exists (select 1 from public.invoices where deal_id = p_deal and kind = p_kind and status in ('unpaid', 'pending', 'paid')) then
    raise exception 'That bill has already been raised for this deal' using errcode = '23505';
  end if;
  select * into sp from public.sale_properties where id = d.property_id;

  select coalesce(sum(amount_kes), 0) into v_paid from public.invoices where deal_id = p_deal and status = 'paid';
  v_amount := coalesce(p_amount, case p_kind
    when 'booking_fee'  then d.booking_fee_kes
    when 'deposit'      then d.deposit_kes
    else d.price_kes - v_paid end);
  if v_amount is null or v_amount <= 0 then
    raise exception 'There is nothing left to bill on this deal' using errcode = '22023';
  end if;
  if v_paid + v_amount > d.price_kes then
    raise exception 'That would bill more than the agreed price of KES %', to_char(d.price_kes, 'FM999,999,999') using errcode = '22023';
  end if;

  v_label := case p_kind when 'booking_fee' then 'Booking fee' when 'deposit' then 'Deposit' else 'Balance of the price' end;
  insert into public.invoices (unit_id, payer_id, deal_id, kind, description, amount_kes, due_on, status, etims_required)
  values (sp.unit_id, d.buyer_id, p_deal, p_kind,
          format('%s, %s', v_label, sp.name), v_amount::integer,
          coalesce(p_due, current_date + case p_kind when 'booking_fee' then 3 when 'deposit' then 14 else 30 end),
          'unpaid', true)
  returning id into v_invoice;

  insert into public.invoice_lines (invoice_id, kind, description, amount_kes, evidence, sort)
  values (v_invoice, p_kind::text, format('%s, %s', v_label, sp.name), v_amount::integer,
          jsonb_build_object('facts', jsonb_build_array(
            jsonb_build_object('label', 'Property', 'value', sp.name),
            jsonb_build_object('label', 'Agreed price', 'value', 'KES ' || to_char(d.price_kes, 'FM999,999,999')),
            jsonb_build_object('label', 'Paid so far', 'value', 'KES ' || to_char(v_paid, 'FM999,999,999')),
            jsonb_build_object('label', 'This bill', 'value', 'KES ' || to_char(v_amount, 'FM999,999,999'))),
            'computed', case p_kind
              when 'deposit' then format('%s%% deposit on the agreed price', sp.deposit_pct)
              when 'booking_fee' then 'Reserves the property while the paperwork is prepared'
              else 'The agreed price less everything paid so far' end), 10);

  insert into public.deal_events (deal_id, author_id, kind, body)
  values (p_deal, auth.uid(), 'bill', format('%s of KES %s raised.', v_label, to_char(v_amount, 'FM999,999,999')));
  return json_build_object('invoice_id', v_invoice, 'amount_kes', v_amount, 'kind', p_kind);
end $$;

-- Called by the server after a sale bill is paid, so the pipeline follows the money.
create or replace function public.settle_deal_stage(p_invoice uuid)
returns public.sale_stage language plpgsql security definer set search_path = public as $$
declare i public.invoices; d public.deals; v_next public.sale_stage;
begin
  select * into i from public.invoices where id = p_invoice;
  if not found or i.deal_id is null or i.status <> 'paid' then return null; end if;
  select * into d from public.deals where id = i.deal_id for update;
  if not found or d.stage in ('completed', 'cancelled') then return d.stage; end if;

  v_next := case i.kind when 'booking_fee' then 'booking_paid' when 'deposit' then 'deposit_paid' else null end::public.sale_stage;
  if v_next is null then return d.stage; end if;
  -- Never move a deal backwards: a late booking fee on a deal already at
  -- deposit stage just gets logged.
  if array_position(array['enquiry', 'viewing', 'reserved', 'booking_paid', 'deposit_paid', 'agreement', 'completed']::text[], v_next::text)
     > array_position(array['enquiry', 'viewing', 'reserved', 'booking_paid', 'deposit_paid', 'agreement', 'completed']::text[], d.stage::text) then
    update public.deals set stage = v_next where id = d.id returning * into d;
    update public.sale_properties set status = 'reserved' where id = d.property_id and status = 'live';
  end if;
  insert into public.deal_events (deal_id, kind, body)
  values (d.id, 'payment', format('%s of KES %s received.', i.description, to_char(i.amount_kes, 'FM999,999,999')));
  return d.stage;
end $$;

-- A buyer paying a booking fee by paybill has no account to hang the payment on,
-- so the operator matches it by hand like any other. 0001 only allowed matching
-- to a bill against a home; this also allows a bill against a deal.
create or replace function public.match_payment(p_payment uuid, p_invoice uuid)
returns json language plpgsql security definer set search_path = public as $$
declare p public.payments; i public.invoices; v_allowed boolean;
begin
  select * into i from public.invoices where id = p_invoice for update;
  if not found then
    raise exception 'That bill no longer exists' using errcode = '22023';
  end if;
  v_allowed := (i.unit_id is not null and public.operates_unit(i.unit_id))
            or (i.deal_id is not null and exists (select 1 from public.deals d where d.id = i.deal_id and d.org_id = public.my_org()));
  if not v_allowed then
    raise exception 'You can only match payments to bills in your own estates or on your own sales' using errcode = '42501';
  end if;
  select * into p from public.payments where id = p_payment and status = 'unmatched' for update;
  if not found then
    raise exception 'That payment is already matched' using errcode = '22023';
  end if;
  update public.payments set invoice_id = i.id, payer_id = coalesce(i.payer_id, p.payer_id), status = 'success', completed_at = now()
   where id = p.id;
  if p.amount_kes >= i.amount_kes then
    update public.invoices set status = 'paid', paid_at = now() where id = i.id;
    -- A sale bill going paid is what moves the deal on.
    if i.deal_id is not null then perform public.settle_deal_stage(i.id); end if;
  end if;
  return json_build_object('payment_id', p.id, 'invoice_id', i.id, 'invoice_paid', p.amount_kes >= i.amount_kes);
end $$;

-- ----------------------------------------------------------------------- grants
do $$
declare f text;
begin
  foreach f in array array[
    'match_payment(uuid,uuid)',
    'raise_penalty(uuid,public.penalty_reason,integer,text,jsonb,text[],uuid,uuid)',
    'waive_penalty(uuid,text)', 'dispute_penalty(uuid,text,text[])', 'uphold_penalty(uuid,text)',
    'report_incident(uuid,public.incident_kind,text,text,public.severity,text,text,timestamptz,boolean,boolean,text[])',
    'set_incident_status(uuid,public.incident_status,text,uuid)',
    'add_incident_update(uuid,text,boolean,text[])',
    'open_caretaker_thread(uuid,text,text,text,boolean)', 'post_caretaker_message(uuid,text,text[])',
    'close_caretaker_thread(uuid)',
    'add_sale_property(text,public.property_kind,text,bigint,integer,numeric,text,uuid,integer,date)',
    'create_deal(uuid,text,text,text,public.lead_source,text,date)',
    'advance_deal(uuid,text)', 'cancel_deal(uuid,text)',
    'raise_deal_invoice(uuid,public.invoice_kind,bigint,date)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Server-only: the daily job calls these with the service role.
revoke execute on function public.apply_late_penalties() from public, anon, authenticated;
revoke execute on function public.settle_deal_stage(uuid) from public, anon, authenticated;
revoke execute on function public.ensure_invoice_lines(uuid) from public, anon, authenticated;

-- --------------------------------------------------------------------- storage
-- Evidence bucket. Residents upload photos of what they are reporting into a
-- folder named after their own user id; estate staff read the whole bucket.
insert into storage.buckets (id, name, public) values ('evidence', 'evidence', false) on conflict (id) do nothing;

create policy "evidence: uploader reads" on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "evidence: staff read" on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and (public.my_org() is not null or public.has_role('caretaker')));
create policy "evidence: uploader writes" on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -------------------------------------------------------------------- realtime
-- Residents hear the caretaker's reply, and staff hear new reports, as they land.
alter publication supabase_realtime add table public.caretaker_messages;
alter publication supabase_realtime add table public.incidents;
