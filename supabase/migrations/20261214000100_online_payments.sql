-- Uttam Niketan: online fee payments (ERP Architecture §9.3, Phase 6).
-- Gateway decided 2026-12-14: Razorpay, merchant account under the school's
-- own entity -- see docs/PROJECT_ROADMAP.md §23 and docs/handover/known-issues.md #16.
--
-- Design notes:
--
-- * fee_payments already has gateway/gateway_order_id/gateway_payment_id/
--   gateway_payload columns (20261120000200_fees.sql) -- no change needed
--   there. This migration adds the two new tables/functions Phase 6 needs.
--
-- * payment_orders is the trusted link between "an order we created" and
--   "the invoice/amount it was for" -- record_online_payment() derives
--   invoice_id and amount from THIS table, never from a client-supplied
--   value. Critically, the table's own `amount` is never client-writable
--   either: there is no direct INSERT grant on it. The only way a row gets
--   created is create_payment_order(), which re-derives the amount from
--   the invoice's own live balance itself -- a guardian cannot create an
--   order claiming a different (smaller) amount than what the invoice
--   actually owes, even by calling the Supabase REST API directly instead
--   of going through the app's server action. Combined with
--   gateway_order_id's uniqueness (a given Razorpay order can only ever be
--   tied to one invoice/amount pairing, permanently) and Razorpay's own
--   enforcement that a fixed-amount order can only be paid in full (this
--   schema never sets partial_payment on an order), the amount actually
--   captured by Razorpay for a given order_id is guaranteed to equal
--   payment_orders.amount for that order -- there's no way to create a
--   real, signature-valid payment for a given order_id and have it
--   recorded against an invoice for a different amount than that order
--   was for.
--
-- * Signature verification happens inside the database function using
--   pgcrypto's hmac(), not in application code -- the secret never leaves
--   Postgres, and the function is the single place (like every other
--   financial write in this codebase) where the real authorization check
--   lives, not the client, not even the server action. A guardian's own
--   session calling this function and Razorpay's own server-to-server
--   webhook calling it (as service_role, auth.uid() is null in that
--   context) both go through the exact same check -- there is no second,
--   weaker code path. The authorization check (does this caller own this
--   order?) happens BEFORE the idempotent-return shortcut below, not after
--   -- otherwise a caller who merely guesses or already knows someone
--   else's gateway_payment_id could read back that family's payment row
--   without ever being authorized to.
--
-- * Idempotent by construction: fee_payments.gateway_payment_id is already
--   unique (20261120000200_fees.sql). A retried confirm (client callback
--   firing twice, or racing the webhook) looks up the existing row and
--   returns it rather than erroring or double-recording -- but only after
--   the same ownership check every other path goes through.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- private.app_secrets: a minimal secret store readable only from inside a
-- security-definer function. Explicitly revoked from every role, including
-- service_role and the function itself's default PUBLIC execute grant
-- below -- Postgres grants EXECUTE on a new function to PUBLIC by default
-- unless revoked, so this is not optional even though the `private` schema
-- itself is never exposed to PostgREST (defense in depth: a schema
-- exposure change elsewhere should not be the only thing standing between
-- this secret and anyone with a database session).
-- ---------------------------------------------------------------------------

create table private.app_secrets (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

revoke all on private.app_secrets from public, anon, authenticated, service_role;

create function private.get_secret(p_key text)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select value from private.app_secrets where key = p_key;
$$;

revoke all on function private.get_secret(text) from public, anon, authenticated, service_role;
-- Not granted to anyone -- called only from other security-definer
-- functions in this schema, which run with the owner's privileges
-- regardless of grants on objects they own.

-- ---------------------------------------------------------------------------
-- payment_orders: one row per Razorpay order created for an invoice.
-- No INSERT grant to authenticated -- every row is created exclusively
-- through create_payment_order() below, which computes `amount` itself.
-- status moves created -> consumed when record_online_payment succeeds;
-- never deleted.
-- ---------------------------------------------------------------------------

create type public.payment_order_status as enum ('created', 'consumed');

create table public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id),
  invoice_id uuid not null,
  guardian_id uuid not null references public.guardians (id),
  amount numeric(10, 2) not null check (amount > 0),
  gateway_order_id text not null unique,
  status public.payment_order_status not null default 'created',
  created_at timestamptz not null default now(),
  foreign key (invoice_id, school_id) references public.student_invoices (id, school_id)
);

create index payment_orders_invoice_idx on public.payment_orders (invoice_id);

revoke all on public.payment_orders from anon, authenticated;
grant select on public.payment_orders to authenticated;
grant select on public.payment_orders to service_role;

alter table public.payment_orders enable row level security;

-- A guardian may read only orders for one of their own linked children's
-- invoices, in their own school. Admin can read every order for their
-- school (support/debugging).
create policy payment_orders_select on public.payment_orders
  for select to authenticated
  using (
    private.is_guardian_of(
      (select student_id from public.student_invoices where id = payment_orders.invoice_id)
    )
    or (school_id = (select private.current_school_id()) and (select private.is_admin()))
  );

-- ---------------------------------------------------------------------------
-- create_payment_order: the only way a payment_orders row comes into
-- existence. The amount actually STORED is recomputed fresh, here, from
-- the invoice's own live balance, never accepted as the source of truth --
-- a guardian cannot create an order record claiming to owe less than their
-- invoice actually shows, regardless of what their own client code sends.
--
-- p_expected_amount is the amount the Razorpay order (created via REST in
-- app code, BEFORE this call) was actually told to charge. It is a
-- consistency check, not a trust boundary: if it disagrees with the
-- balance this function independently computes -- e.g. a cash payment
-- landed between the app's invoice read and this call -- no row is
-- created at all, full stop. Without this check, a stale real Razorpay
-- order could be left able to pay an amount smaller than whatever balance
-- a *later*, successful create_payment_order call might compute, and a
-- payment against that stale order would then credit the invoice for more
-- than was actually captured.
-- ---------------------------------------------------------------------------

create function public.create_payment_order(p_invoice_id uuid, p_gateway_order_id text, p_expected_amount numeric)
returns public.payment_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.student_invoices;
  v_paid numeric(10, 2);
  v_balance numeric(10, 2);
  v_order public.payment_orders;
begin
  if not private.is_guardian_of(
    (select student_id from public.student_invoices where id = p_invoice_id)
  ) then
    raise exception 'Not authorized to pay this invoice' using errcode = '42501';
  end if;

  select * into v_invoice from public.student_invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0) into v_paid from public.fee_payments where invoice_id = v_invoice.id;
  v_balance := v_invoice.total_amount - v_paid;
  if v_balance <= 0 then
    raise exception 'This invoice has no balance due' using errcode = '55000';
  end if;
  if v_balance is distinct from p_expected_amount then
    raise exception 'Invoice balance changed; please try again' using errcode = '55000';
  end if;

  insert into public.payment_orders (school_id, invoice_id, guardian_id, amount, gateway_order_id)
  values (v_invoice.school_id, v_invoice.id, (select auth.uid()), v_balance, p_gateway_order_id)
  returning * into v_order;

  return v_order;
end;
$$;

revoke all on function public.create_payment_order(uuid, text, numeric) from public, anon;
grant execute on function public.create_payment_order(uuid, text, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- record_online_payment: the one write path for a verified online payment.
-- Callable by the paying guardian's own session (client-side checkout
-- callback, for immediate UI feedback) and by the webhook route running as
-- service_role (the authoritative safety net, per §9.3) -- same function,
-- same signature check, either way.
-- ---------------------------------------------------------------------------

create function public.record_online_payment(
  p_gateway_order_id text,
  p_gateway_payment_id text,
  p_gateway_signature text
)
returns public.fee_payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders;
  v_invoice public.student_invoices;
  v_existing public.fee_payments;
  v_payment public.fee_payments;
  v_secret text;
  v_expected text;
  v_paid numeric(10, 2);
  v_actor uuid;
begin
  if p_gateway_order_id is null or p_gateway_payment_id is null or p_gateway_signature is null then
    raise exception 'Order id, payment id and signature are all required' using errcode = '22023';
  end if;

  select * into v_order from public.payment_orders where gateway_order_id = p_gateway_order_id for update;
  if not found then
    raise exception 'Payment order not found' using errcode = 'P0002';
  end if;

  -- Authorization is checked BEFORE the idempotent-return shortcut below --
  -- otherwise a caller who merely knows (or guesses) someone else's
  -- gateway_payment_id could read back that family's payment details
  -- without ever being authorized to touch this order. auth.uid() is null
  -- when called as service_role (the webhook route); that path is trusted
  -- by the signature check further down, same as every other caller.
  v_actor := (select auth.uid());
  if v_actor is not null and v_actor <> v_order.guardian_id and not private.is_admin() then
    raise exception 'Not authorized to confirm this payment' using errcode = '42501';
  end if;

  -- Idempotent: a payment already recorded for this exact order+payment
  -- pair is returned as-is, never re-inserted or re-verified. Scoped to
  -- BOTH ids, not gateway_payment_id alone -- otherwise an authorized
  -- caller for their OWN order (any order, even a trivial one) could
  -- supply a different family's gateway_payment_id and have it returned
  -- here without ever passing a signature check, an IDOR regardless of
  -- how guessable that id is. gateway_payment_id is unique across
  -- fee_payments (20261120000200_fees.sql), so finding one for this exact
  -- order_id is equivalent to finding one for this payment_id at all.
  select * into v_existing from public.fee_payments
  where gateway_payment_id = p_gateway_payment_id and gateway_order_id = p_gateway_order_id;
  if found then
    return v_existing;
  end if;
  if exists (select 1 from public.fee_payments where gateway_payment_id = p_gateway_payment_id) then
    -- Already recorded, but under a different order -- should be
    -- impossible if Razorpay payment ids are only ever used once, but
    -- fail loudly rather than silently proceeding to a duplicate-key
    -- error with a less clear message.
    raise exception 'This payment has already been recorded under a different order' using errcode = '55000';
  end if;

  if v_order.status <> 'created' then
    raise exception 'This order has already been consumed' using errcode = '55000';
  end if;

  v_secret := private.get_secret('razorpay_key_secret');
  if v_secret is null or btrim(v_secret) = '' then
    raise exception 'Payment gateway is not configured' using errcode = '55000';
  end if;

  v_expected := encode(
    hmac(p_gateway_order_id || '|' || p_gateway_payment_id, v_secret, 'sha256'),
    'hex'
  );
  if v_expected <> lower(p_gateway_signature) then
    raise exception 'Invalid payment signature' using errcode = '42501';
  end if;

  select * into v_invoice from public.student_invoices where id = v_order.invoice_id for update;
  if not found or v_invoice.school_id is distinct from v_order.school_id then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;

  insert into public.fee_payments (
    school_id, invoice_id, amount, method, gateway, gateway_order_id, gateway_payment_id,
    status, recorded_via
  )
  values (
    v_order.school_id, v_order.invoice_id, v_order.amount, 'online', 'razorpay',
    p_gateway_order_id, p_gateway_payment_id, 'completed', v_order.guardian_id
  )
  returning * into v_payment;

  update public.payment_orders set status = 'consumed' where id = v_order.id;

  select coalesce(sum(amount), 0) into v_paid from public.fee_payments where invoice_id = v_invoice.id;
  update public.student_invoices
  set status = (case
    when v_paid >= v_invoice.total_amount then 'paid'
    when v_paid > 0 then 'partial'
    else 'unpaid'
  end)::public.invoice_status
  where id = v_invoice.id;

  insert into public.audit_logs (school_id, actor_id, action, entity_type, entity_id, details)
  values (
    v_order.school_id, coalesce(v_actor, v_order.guardian_id), 'fee.payment.online', 'fee_payment', v_payment.id,
    jsonb_build_object('invoice_id', v_invoice.id, 'amount', v_order.amount, 'gateway_order_id', p_gateway_order_id)
  );

  return v_payment;
end;
$$;

revoke all on function public.record_online_payment(text, text, text) from public, anon;
grant execute on function public.record_online_payment(text, text, text) to authenticated, service_role;
