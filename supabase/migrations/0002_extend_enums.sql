-- =============================================================================
-- MKeja, migration 2: new enum values
--
-- Postgres will not let a transaction add an enum value and then use it, so the
-- additions live in their own migration. Everything that reads them is in 0003.
-- =============================================================================

-- Caretakers are estate staff: they answer residents, handle incidents and see
-- the gate. They are not operators, so they never touch money or leases.
alter type public.app_role add value if not exists 'caretaker';

-- Bills a tenant or a buyer can be asked to pay.
alter type public.invoice_kind add value if not exists 'penalty';      -- a charge with evidence behind it
alter type public.invoice_kind add value if not exists 'booking_fee';  -- reserves a home for sale
alter type public.invoice_kind add value if not exists 'deposit';      -- the deposit on a sale
alter type public.invoice_kind add value if not exists 'sale_balance';  -- what is left after the deposit
