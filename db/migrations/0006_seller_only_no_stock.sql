-- One role (seller) and no stock keeping (DECISIONS D-027). Nothing is dropped: the role and stock
-- tables move to the "archive" schema, which the app role cannot reach.

-- RLS is forced on the owner too, so without this the updates below would silently match no rows.
ALTER TABLE sale_items NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE inventory_units NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE in_app_notifications NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- The IMEI / serial number now lives on the sale line, so receipts keep showing it.
ALTER TABLE sale_items ADD COLUMN serial text;--> statement-breakpoint
UPDATE sale_items i SET serial = coalesce(u.imei1, u.serial)
  FROM inventory_units u WHERE u.tenant_id = i.tenant_id AND u.id = i.unit_id;--> statement-breakpoint
ALTER TABLE sale_items DROP CONSTRAINT sale_items_amounts_check;--> statement-breakpoint
ALTER TABLE sale_items DROP COLUMN unit_id;--> statement-breakpoint
ALTER TABLE sale_items ADD CONSTRAINT sale_items_amounts_check CHECK (qty > 0 and discount >= 0 and line_total = qty * unit_price - discount and line_total >= 0 and (serial is null or qty = 1));--> statement-breakpoint

-- Low-stock notices link to a page that no longer exists.
DELETE FROM in_app_notifications WHERE kind = 'lowStock';--> statement-breakpoint

ALTER TABLE sale_items FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE inventory_units FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE in_app_notifications FORCE ROW LEVEL SECURITY;--> statement-breakpoint

DROP TRIGGER inventory_movements_apply ON inventory_movements;--> statement-breakpoint
DROP FUNCTION apply_inventory_movement();--> statement-breakpoint

CREATE SCHEMA archive;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'inventory_balances', 'inventory_units', 'inventory_movements', 'transfers', 'transfer_items',
    'roles', 'role_permissions', 'membership_roles'
  ] LOOP
    EXECUTE format('REVOKE ALL ON %I FROM nasiya_app', t);
    EXECUTE format('ALTER TABLE %I SET SCHEMA archive', t);
  END LOOP;
END $$;
