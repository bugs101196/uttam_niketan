-- Uttam Niketan: online fee payments (ERP Architecture §9.3, Phase 6).
-- Gateway decided 2026-12-14: Razorpay, merchant account under the school's
-- own entity -- see docs/PROJECT_ROADMAP.md §23 and docs/handover/known-issues.md #16.
--
-- Design notes:
--
-- * fee_payments already has gateway/gateway_order_id/gateway_payment_id/
--   gateway_payload columns (20261120000200_fees.sql) -- no change needed
--   there. This migration adds the one new table (payment_orders) and the
--   one new function (record_online_payment) that Phase 6 actually needs.
--
-- * payment_orders is the trusted link between "an order we created" and
--   "the invoice/amount it was for" -- record_online_payment() derives
--   invoice_id and amount from THIS table, never from a client-supplied
--   value, closing the obvious attack (a guardian paying a small amount
--   against someone else's invoice by passing a mismatched invoice_id).
--
-- * Signature verification happens inside the database function using
--   pgcrypto's hmac(), not in application code -- the secret never leaves
--   Postgres, and the function is the single place (like every other
--   financial write in this codebase) where the real authorization check
--   lives, not the client, not even the server action. A guardian's own
--   session calling this function and Razorpay's own server-to-server
--   webhook calling it (as service_role, auth.uid() is null in that
--   context) both go through the exact same check -- there is no second,
--   weaker code path.
--
-- * Idempotent by construction: fee_payments.gateway_payment_id is already
--   unique (20261120000200_fees.sql). A retried confirm (client callback
--   firing twice, or racing the webhook) looks up the existing row and
--   returns it rather than erroring or double-recording.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- private.app_secrets: a minimal secret store readable only from inside a
-- security-definer function (never granted to anon/authenticated/service_role
-- directly). Holds the Razorpay key secret used for signature verification.
-- Seeded by the project owner via the SQL Editor, same operational pattern
-- as supabase/setup/*.sql -- never via a migration, so the real secret is
-- never committed to source control.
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

-- Not granted to anyone -- called only from other security-definer
-- functions in this schema, which run with the owner's privileges.

-- ---------------------------------------------------------------------------
-- payment_orders: one row per Razorpay order created for an invoice.
-- Written by the guardian's own server action right after the order is
-- created via Razorpay's REST API (createOrder(), app code, not this
-- migration). status moves created -> consumed when record_online_payment
-- succeeds; never deleted.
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

revoke all on public.payment_orders from anon;
grant select, insert on public.payment_orders to authenticated;
grant select on public.payment_orders to service_role;

alter table public.payment_orders enable row level security;

-- A guardian may create (and later read) an order only for one of their own
-- linked children's invoices, in their own school. Admin can read every
-- order for their school (support/debugging), never create one -- order
-- creation is guardian-initiated only.
create policy payment_orders_select on public.payment_orders
  for select to authenticated
  using (
    private.is_guardian_of(
      (select student_id from public.student_invoices where id = payment_orders.invoice_id)
    )
    or (school_id = (select private.current_school_id()) and (select private.is_admin()))
  );

create policy payment_orders_insert_guardian on public.payment_orders
  for insert to authenticated
  with check (
    guardian_id = (select auth.uid())
    and private.is_guardian_of(
      (select student_id from public.student_invoices where id = payment_orders.invoice_id)
    )
  );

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

  -- Idempotent: a payment already recorded for this gateway_payment_id is
  -- returned as-is, never re-inserted or re-verified.
  select * into v_existing from public.fee_payments where gateway_payment_id = p_gateway_payment_id;
  if found then
    return v_existing;
  end if;

  select * into v_order from public.payment_orders where gateway_order_id = p_gateway_order_id for update;
  if not found then
    raise exception 'Payment order not found' using errcode = 'P0002';
  end if;
  if v_order.status <> 'created' then
    raise exception 'This order has already been consumed' using errcode = '55000';
  end if;

  -- auth.uid() is null when called as service_role (the webhook route) --
  -- that path is trusted by the signature check below, same as every other
  -- caller. A different, authenticated guardian (or anyone who is not an
  -- admin) may not consume someone else's order.
  v_actor := (select auth.uid());
  if v_actor is not null and v_actor <> v_order.guardian_id and not private.is_admin() then
    raise exception 'Not authorized to confirm this payment' using errcode = '42501';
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
