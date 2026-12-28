-- Buying tokens with Toss Payments.
--   1. The server makes a token_orders row for the pack the student picked
--      (packs and prices live in src/lib/tokens.ts) and the Toss widget
--      takes payment for that order id and amount.
--   2. Toss sends the student back with paymentKey, orderId and amount. The
--      server checks the amount against the order, confirms the payment
--      with Toss using the secret key, then calls complete_token_order().
--   3. complete_token_order() adds the tokens to credit_ledger with reason
--      'purchase' and the Toss paymentKey, which is unique, so one payment
--      can never add tokens twice.
-- Only the server (service role) writes orders and purchases. Admin grants
-- are unchanged.

create table public.token_orders (
  order_id    text primary key check (order_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  pack_id     text not null check (char_length(pack_id) <= 20),
  amount_won  integer not null check (amount_won > 0),
  tokens      integer not null check (tokens > 0),
  status      text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  payment_key text unique check (char_length(payment_key) <= 200),
  method      text check (char_length(method) <= 50),
  created_at  timestamptz not null default now(),
  paid_at     timestamptz
);
create index on public.token_orders (user_id, created_at desc);
alter table public.token_orders enable row level security;
revoke all on public.token_orders from anon;
revoke insert, update, delete, truncate on public.token_orders from authenticated;
create policy "Students read their own orders" on public.token_orders
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

alter table public.credit_ledger drop constraint credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('grant', 'revoke', 'consume', 'restore', 'continue', 'purchase'));
alter table public.credit_ledger add column toss_payment_key text unique check (char_length(toss_payment_key) <= 200);
alter table public.credit_ledger add constraint credit_ledger_purchase_has_payment
  check ((reason = 'purchase') = (toss_payment_key is not null));

-- Marks a confirmed order paid and adds its tokens, once. Returns the
-- tokens added, or 0 if this payment was already recorded.
create function public.complete_token_order(p_order_id text, p_payment_key text, p_method text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.token_orders;
begin
  select * into v_order from public.token_orders where order_id = p_order_id for update;
  if v_order.order_id is null then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if v_order.status = 'paid' then
    return 0;
  end if;
  update public.token_orders
  set status = 'paid', payment_key = p_payment_key, method = left(p_method, 50), paid_at = now()
  where order_id = p_order_id;
  insert into public.credit_ledger (user_id, delta, reason, note, toss_payment_key)
  values (v_order.user_id, v_order.tokens, 'purchase', 'Toss order ' || p_order_id, p_payment_key);
  return v_order.tokens;
end;
$$;
revoke execute on function public.complete_token_order(text, text, text) from public, anon, authenticated;
grant execute on function public.complete_token_order(text, text, text) to service_role;
