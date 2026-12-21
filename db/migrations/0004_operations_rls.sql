-- Privileges, row-level security and database-level invariants for the operations tables
-- (catalog, inventory, customers, sales, cash, agreements, payments, portal, notifications,
-- platform). Same rules as 0001_rls.sql: the app role gets only what is granted here.

-- Append-only financial and stock facts get SELECT, INSERT only. Where a row has a lifecycle, only
-- the lifecycle columns are updatable (column grants), so amounts and terms can never be edited.
GRANT SELECT, INSERT, UPDATE ON counters TO nasiya_app;
GRANT SELECT, INSERT, UPDATE ON products, product_variants TO nasiya_app;
-- on_hand changes only through inventory_movements (trigger below); the app may set thresholds.
GRANT SELECT, INSERT (tenant_id, branch_id, variant_id, low_stock), UPDATE (low_stock) ON inventory_balances TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (status, branch_id) ON inventory_units TO nasiya_app;
GRANT SELECT, INSERT ON inventory_movements, transfer_items TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (status, received_by, received_at) ON transfers TO nasiya_app;
-- Merging customers (PRD D-3) moves records to the surviving profile: customer_id is updatable.
GRANT SELECT, INSERT, UPDATE (full_name, phone, phone2, address, notes, consent, merged_into_id) ON customers TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (closed_at, expected_amount, counted_amount, note) ON cash_sessions TO nasiya_app;
GRANT SELECT, INSERT ON cash_movements, sale_returns, installment_schedule_items, payment_allocations, payment_reversals TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (status, cancelled_at, cancel_reason, customer_id) ON sales TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (return_id) ON sale_items TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (status, acknowledged_at, acknowledged_by, warnings_explained, cancelled_at, cancel_reason, customer_id)
  ON installment_agreements TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (customer_id) ON payments, customer_credit_entries, refunds TO nasiya_app;
GRANT SELECT, INSERT, DELETE ON reconciliation_marks TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (customer_id, revoked_at, failed_attempts, locked_until, last_used_at) ON portal_tokens TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (read_at) ON in_app_notifications TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (status, attempts, next_attempt_at, last_error, sent_at, customer_id) ON notification_outbox TO nasiya_app;
GRANT SELECT, INSERT, UPDATE (plan_key, status, current_period_end, updated_at) ON tenant_subscriptions TO nasiya_app;

-- Platform tables hold no tenant data. Only platform admins change them (checked in server code).
GRANT SELECT, UPDATE (name, limits, price_uzs, is_public) ON plans TO nasiya_app;
GRANT SELECT, INSERT, UPDATE ON platform_settings TO nasiya_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'counters', 'products', 'product_variants', 'inventory_balances', 'inventory_units', 'inventory_movements',
    'transfers', 'transfer_items', 'customers', 'cash_sessions', 'cash_movements', 'sales', 'sale_items',
    'sale_returns', 'installment_agreements', 'installment_schedule_items', 'payments', 'payment_allocations',
    'payment_reversals', 'customer_credit_entries', 'refunds', 'reconciliation_marks', 'portal_tokens',
    'in_app_notifications', 'notification_outbox', 'tenant_subscriptions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())', t);
  END LOOP;
END $$;

-- PRD C-4: stock changes only through movements. Each movement adjusts the branch balance; the
-- balance CHECK (on_hand >= 0) rejects a movement that would oversell, and the row lock taken by
-- the update serialises concurrent sales of the same variant (R9). Runs as the owner because the
-- app role may not write on_hand; RLS still applies (FORCE), with the transaction's tenant.
CREATE FUNCTION apply_inventory_movement() RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  -- Update first: INSERT … ON CONFLICT checks the CHECK on the proposed row (on_hand = qty) before
  -- it finds the conflict, so a sale (negative qty) must never take the insert path for an
  -- existing balance.
  UPDATE inventory_balances SET on_hand = on_hand + NEW.qty
   WHERE tenant_id = NEW.tenant_id AND branch_id = NEW.branch_id AND variant_id = NEW.variant_id;
  IF NOT FOUND THEN
    INSERT INTO inventory_balances (tenant_id, branch_id, variant_id, on_hand)
    VALUES (NEW.tenant_id, NEW.branch_id, NEW.variant_id, NEW.qty)
    ON CONFLICT (tenant_id, branch_id, variant_id)
    DO UPDATE SET on_hand = inventory_balances.on_hand + EXCLUDED.on_hand;
  END IF;
  RETURN NULL;
END
$$;
CREATE TRIGGER inventory_movements_apply AFTER INSERT ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION apply_inventory_movement();

-- FI-1 / FI-2: an agreement's schedule matches its terms at commit: the down payment as item 0
-- (when there is one) and installments 1…n summing to the financed amount.
CREATE FUNCTION check_agreement_schedule() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE
  -- Through jsonb: PL/pgSQL resolves every NEW.field in a CASE, and each table has only one of them.
  aid uuid := (to_jsonb(NEW) ->> CASE TG_TABLE_NAME WHEN 'installment_agreements' THEN 'id' ELSE 'agreement_id' END)::uuid;
  a installment_agreements;
  installments bigint;
  down bigint;
  n int;
BEGIN
  SELECT * INTO a FROM installment_agreements WHERE tenant_id = NEW.tenant_id AND id = aid;
  SELECT coalesce(sum(amount) FILTER (WHERE seq > 0), 0), coalesce(sum(amount) FILTER (WHERE seq = 0), 0),
         count(*) FILTER (WHERE seq > 0)
    INTO installments, down, n
    FROM installment_schedule_items WHERE tenant_id = NEW.tenant_id AND agreement_id = aid;
  IF installments <> a.financed OR down <> a.down_payment OR n <> a.installments_count THEN
    RAISE EXCEPTION 'schedule of agreement % does not match its terms', aid USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER installment_agreements_schedule AFTER INSERT ON installment_agreements
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_agreement_schedule();
CREATE CONSTRAINT TRIGGER installment_schedule_items_sum AFTER INSERT ON installment_schedule_items
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_agreement_schedule();

-- FI-3 / FI-4: allocations of a payment never exceed it, stay inside the payment's agreement, and
-- net (non-reversed) allocations of an item never exceed the item.
CREATE FUNCTION check_payment_allocation() RETURNS trigger LANGUAGE plpgsql
AS $$
DECLARE
  p payments;
  item installment_schedule_items;
BEGIN
  SELECT * INTO p FROM payments WHERE tenant_id = NEW.tenant_id AND id = NEW.payment_id;
  SELECT * INTO item FROM installment_schedule_items WHERE tenant_id = NEW.tenant_id AND id = NEW.item_id;
  IF item.agreement_id <> p.agreement_id THEN
    RAISE EXCEPTION 'allocation outside the payment''s agreement' USING ERRCODE = 'check_violation';
  END IF;
  IF (SELECT sum(amount) FROM payment_allocations WHERE tenant_id = NEW.tenant_id AND payment_id = NEW.payment_id) > p.amount THEN
    RAISE EXCEPTION 'allocations exceed payment %', p.id USING ERRCODE = 'check_violation';
  END IF;
  IF (SELECT sum(pa.amount) FROM payment_allocations pa
       WHERE pa.tenant_id = NEW.tenant_id AND pa.item_id = NEW.item_id
         AND NOT EXISTS (SELECT 1 FROM payment_reversals r WHERE r.tenant_id = pa.tenant_id AND r.payment_id = pa.payment_id)
     ) > item.amount THEN
    RAISE EXCEPTION 'schedule item % over-allocated', item.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER payment_allocations_check AFTER INSERT ON payment_allocations
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_payment_allocation();

-- FI-6: customer credit never goes below zero.
CREATE FUNCTION check_customer_credit() RETURNS trigger LANGUAGE plpgsql
AS $$
BEGIN
  IF (SELECT sum(amount) FROM customer_credit_entries WHERE tenant_id = NEW.tenant_id AND customer_id = NEW.customer_id) < 0 THEN
    RAISE EXCEPTION 'customer credit below zero' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END
$$;
CREATE CONSTRAINT TRIGGER customer_credit_entries_balance AFTER INSERT OR UPDATE OF customer_id ON customer_credit_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_customer_credit();

-- Plan catalogue. Limits and prices are placeholders to validate with the market (Q-P1); platform
-- admins edit them. Price null = "by agreement".
INSERT INTO plans (key, name, limits, price_uzs, is_public, sort) VALUES
  ('starter', 'Starter', '{"branches": 3, "staff": 10, "products": 500}', NULL, true, 1),
  ('pro', 'Pro', '{"branches": 10, "staff": 50, "products": 5000}', NULL, true, 2),
  ('business', 'Business', '{"branches": null, "staff": null, "products": null}', NULL, true, 3);

-- BHM from 01.09.2026 per a secondary source (COMPLIANCE_RESEARCH.md); only drives the PQ-294
-- price warning. Platform admins update it.
INSERT INTO platform_settings (key, value, effective_from) VALUES ('bhm_uzs', '"440000"', '2026-09-01');
