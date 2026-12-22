import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { branches, productVariants, scheduleItems } from "@/db/schema";
import { addDays, addMonthsClamped, businessDate } from "@/lib/dates";
import { withCheckDigit } from "@/lib/imei";
import { env } from "@/lib/env";
import { withContext } from "@/server/db";
import { confirmAgreement, getAgreement, listAgreements } from "@/server/services/agreements";
import { createBranch } from "@/server/services/branches";
import { closeSession, openSession } from "@/server/services/cash";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { ServiceError } from "@/server/services/context";
import { createCustomer, getCustomer, mergeCustomers } from "@/server/services/customers";
import { listNotifications, runDailyJob } from "@/server/services/notifications";
import { getPayment, recordPayment, refundCredit, reversePayment } from "@/server/services/payments";
import { issuePortalLink, portalView, revokePortalLinks, storefront, verifyPortal } from "@/server/services/portal";
import { cancelInstallmentSale, completeSale, getSale, returnSaleLines, termsHash } from "@/server/services/sales";
import { collectionsReport, dashboard, exportCsv, receivablesReport, salesReport } from "@/server/services/reports";
import { isPlatformAdmin } from "@/server/services/platform";
import { getStoreSettings, updateStoreSettings } from "@/server/services/settings";
import { actor, addMember, adminQuery, createTenant, expectPgError } from "../helpers";

// Synthetic data only. Covers the financial invariants of docs/TEST_PLAN.md (FI-1…FI-10).

type Actor = Awaited<ReturnType<typeof actor>>;
const key = () => randomUUID().replaceAll("-", "");
let serial = Math.floor(Math.random() * 1e8);
const imei = () => withCheckDigit(`35${String(serial++).padStart(12, "0")}`);

async function rejects(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, `expected ${code}`).toBeInstanceOf(ServiceError);
  expect((error as ServiceError).code).toBe(code);
}

let t: Awaited<ReturnType<typeof createTenant>>;
let owner: Actor;
let branchId: string;
let phoneVariant: string;
let cableVariant: string;
let customerId: string;
const today = businessDate();

async function variantOf(productId: string) {
  const [v] = await withContext({ tenantId: t.tenantId }, (tx) => tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, productId)));
  return v.id;
}

const installment = (terms: Partial<{ markup: bigint; downPayment: bigint; count: number; firstDue: string }> = {}) =>
  completeSale(owner, {
    branchId,
    customerId,
    type: "installment",
    lines: [{ variantId: phoneVariant, serial: imei(), qty: 1, discount: 0n }],
    idempotencyKey: key(),
    terms: { markup: 600_000n, downPayment: 600_000n, count: 3, firstDue: addMonthsClamped(today, 1), downMethod: "cash", ...terms },
  });

beforeAll(async () => {
  t = await createTenant();
  owner = await actor(t.userId, t.slug);
  [{ id: branchId }] = await withContext({ tenantId: t.tenantId }, (tx) => tx.select({ id: branches.id }).from(branches));
  const phone = await createProduct(
    owner,
    { name: "Phone X", brand: "Acme", category: "Phones", isSerialized: true, warrantyMonths: 12 },
    { name: "128GB", sku: "PX-128", barcode: null, price: 3_000_000n, cost: 2_000_000n },
  );
  phoneVariant = await variantOf(phone.id);
  const cable = await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CB-1", barcode: "4780000000017", price: 50_000n, cost: 20_000n });
  cableVariant = await variantOf(cable.id);
  await openSession(owner, { branchId, openingFloat: 100_000n });
  const c = await createCustomer(owner, { fullName: "Test Customer", phone: "998900000001", phone2: null, address: null, notes: null, consent: { telegram: true, sms: false } });
  customerId = (c as { id: string }).id;
});

describe("cash sales", () => {
  const sell = (line: { variantId: string; serial?: string; qty?: number; discount?: bigint }, method: "cash" | "card" = "card") =>
    completeSale(owner, { branchId, type: "cash", method, lines: [{ qty: 1, discount: 0n, ...line }], idempotencyKey: key() });

  it("finds products by name, SKU or barcode", async () => {
    for (const q of ["phone", "px-128"]) expect(await searchForSale(owner, q)).toMatchObject([{ variantId: phoneVariant, isSerialized: true, price: "3000000" }]);
    expect(await searchForSale(owner, "4780000000017")).toMatchObject([{ variantId: cableVariant, isSerialized: false }]);
    expect(await searchForSale(owner, "c")).toEqual([]);
  });

  it("needs a valid IMEI or a serial number for a serialized product, and only there", async () => {
    await rejects(sell({ variantId: phoneVariant }), "serialRequired");
    await rejects(sell({ variantId: phoneVariant, serial: "  " }), "serialRequired");
    await rejects(sell({ variantId: phoneVariant, serial: "490154203237519" }), "imeiInvalid"); // wrong check digit
    const code = imei();
    await rejects(
      completeSale(owner, { branchId, type: "cash", method: "card", lines: [code, ` ${code}`].map((serial) => ({ variantId: phoneVariant, serial, qty: 1, discount: 0n })), idempotencyKey: key() }),
      "serialRepeated",
    );
    const phone = await getSale(owner, (await sell({ variantId: phoneVariant, serial: ` ${code} ` })).id);
    expect(phone.lines.map((l) => l.serial)).toEqual([code]);
    const laptop = await getSale(owner, (await sell({ variantId: phoneVariant, serial: "C02XK-1" })).id);
    expect(laptop.lines.map((l) => l.serial)).toEqual(["C02XK-1"]);
    const cable = await getSale(owner, (await sell({ variantId: cableVariant, serial: code, qty: 2 })).id);
    expect(cable.lines.map((l) => [l.serial, l.qty])).toEqual([[null, 2]]);
  });

  it("sells once per idempotency key (FI-8)", async () => {
    const input = { branchId, type: "cash" as const, method: "cash" as const, lines: [{ variantId: cableVariant, qty: 1, discount: 0n }], idempotencyKey: key() };
    const [a, b] = await Promise.all([completeSale(owner, input), completeSale(owner, input)]);
    expect(a.id).toBe(b.id);
    expect([a.replay, b.replay].sort()).toEqual([false, true]);
    expect(await adminQuery("select id from sales where tenant_id = $1 and idempotency_key = $2", [t.tenantId, input.idempotencyKey])).toHaveLength(1);
  });

  it("limits every discount to the store's setting", async () => {
    await sell({ variantId: cableVariant, discount: 2_500n }); // 5%, the default limit
    await rejects(sell({ variantId: cableVariant, discount: 2_501n }), "discountLimit");
    // The rest of this suite gives bigger discounts, which the store allows from here on.
    await updateStoreSettings(owner, { ...(await getStoreSettings(owner)), name: "Test Store", discountLimitPercent: 100 });
  });

  it("records a fully discounted sale without moving money", async () => {
    const sale = await sell({ variantId: cableVariant, discount: 50_000n }, "cash");
    const [row] = await adminQuery<{ total: string; moves: string }>("select s.total, (select count(*) from cash_movements m where m.ref_id = s.id) as moves from sales s where s.id = $1", [sale.id]);
    expect(row).toEqual({ total: "0", moves: "0" });
  });

  it("returns whole lines of a cash sale once", async () => {
    const sale = await sell({ variantId: phoneVariant, serial: imei(), discount: 100_000n }, "cash");
    const items = await adminQuery<{ id: string }>("select id from sale_items where sale_id = $1", [sale.id]);
    const ret = await returnSaleLines(owner, sale.id, items.map((i) => i.id), "Customer changed mind");
    expect(ret.amount).toBe(2_900_000n);
    await rejects(returnSaleLines(owner, sale.id, items.map((i) => i.id), "again"), "saleClosed");
  });
});

describe("installment agreements and payments", () => {
  let agreementId: string;

  it("builds the schedule with the down payment as item 0 (FI-1, FI-2)", async () => {
    const sale = await installment();
    agreementId = sale.agreementId!;
    const a = await getAgreement(owner, agreementId);
    expect(a.agreement.status).toBe("pending");
    expect(a.agreement.warnings).toContain("markupCap"); // 600 000 on 2 400 000 over 3 months = 100%/year
    expect(a.schedule.map((i) => [i.seq, i.amount, i.status])).toEqual([
      [0, 600_000n, "paid"],
      [1, 1_000_000n, "upcoming"],
      [2, 1_000_000n, "upcoming"],
      [3, 1_000_000n, "upcoming"],
    ]);
    expect(a.paid).toBe(600_000n);
    expect(a.remaining).toBe(3_000_000n);
    // The printed hash can be recomputed from the snapshot as the database returns it.
    const [stored] = await adminQuery<{ terms_snapshot: unknown; terms_hash: string }>("select terms_snapshot, terms_hash from installment_agreements where id = $1", [agreementId]);
    expect(termsHash(stored.terms_snapshot)).toBe(stored.terms_hash);
  });

  it("takes payments only after confirmation, with warnings explained", async () => {
    await rejects(recordPayment(owner, { agreementId, amount: 1n, method: "card", idempotencyKey: key() }), "agreementNotActive");
    await rejects(confirmAgreement(owner, agreementId, false), "warningsNotExplained");
    await confirmAgreement(owner, agreementId, true);
    await rejects(confirmAgreement(owner, agreementId, true), "agreementNotPending");
  });

  it("allocates oldest first and puts the overpayment on credit (FI-3, FI-5)", async () => {
    await recordPayment(owner, { agreementId, amount: 1_500_000n, method: "cash", idempotencyKey: key() });
    const last = await recordPayment(owner, { agreementId, amount: 2_000_000n, method: "transfer", reference: "TX-1", idempotencyKey: key() });
    const a = await getAgreement(owner, agreementId);
    expect(a.schedule.every((i) => i.status === "paid")).toBe(true);
    expect(a.view).toBe("completed");
    expect((await getCustomer(owner, customerId)).credit).toBe(500_000n);
    const receipt = await getPayment(owner, last.id);
    expect(receipt.allocations.map((x) => x.amount)).toEqual([500_000n, 1_000_000n]);
    expect(receipt.toCredit).toBe(500_000n);
  });

  it("reverses a payment with compensating entries, never edits (FI-6)", async () => {
    const [last] = (await getAgreement(owner, agreementId)).payments;
    await reversePayment(owner, last.id, "Wrong customer");
    await rejects(reversePayment(owner, last.id, "again"), "alreadyReversed");
    const a = await getAgreement(owner, agreementId);
    expect(a.paid).toBe(2_100_000n);
    expect(a.schedule.map((i) => i.status)).toEqual(["paid", "paid", "partially_paid", "upcoming"]);
    expect((await getCustomer(owner, customerId)).credit).toBe(0n);
    await rejects(refundCredit(owner, { customerId, branchId, amount: 1n, method: "cash", reason: "test", idempotencyKey: key() }), "creditInsufficient");
  });

  it("refunds credit and refuses to overpay from credit", async () => {
    await recordPayment(owner, { agreementId, amount: 2_400_000n, method: "card", idempotencyKey: key() }); // 1 500 000 open → 900 000 credit
    expect((await getCustomer(owner, customerId)).credit).toBe(900_000n);
    // A resubmitted refund (same key) pays out once (FI-8).
    const refund = { customerId, branchId, amount: 400_000n, method: "cash" as const, reason: "Customer asked", idempotencyKey: key() };
    const [r1, r2] = await Promise.all([refundCredit(owner, refund), refundCredit(owner, refund)]);
    expect(r1.id).toBe(r2.id);
    expect([r1.replay, r2.replay].sort()).toEqual([false, true]);
    expect((await getCustomer(owner, customerId)).credit).toBe(500_000n);
    await rejects(recordPayment(owner, { agreementId, amount: 1n, method: "credit", idempotencyKey: key() }), "creditOverpay");
  });

  it("keeps the ledger immutable in the database", async () => {
    await expectPgError(withContext({ tenantId: t.tenantId }, (tx) => tx.update(scheduleItems).set({ amount: 1n }).where(eq(scheduleItems.agreementId, agreementId))), "42501");
    // An extra item breaks Σ = financed: the deferred trigger refuses the commit.
    await expectPgError(
      withContext({ tenantId: t.tenantId }, (tx) => tx.insert(scheduleItems).values({ tenantId: t.tenantId, agreementId, seq: 9, dueDate: today, amount: 1n })),
      "23514",
    );
  });

  it("cancels an installment sale only once nothing is paid on it", async () => {
    const sale = await installment({ markup: 0n, count: 2 });
    await rejects(cancelInstallmentSale(owner, sale.id, "Refused"), "paymentsExist");
    const [down] = (await getAgreement(owner, sale.agreementId!)).payments;
    await reversePayment(owner, down.id, "Refused");
    await cancelInstallmentSale(owner, sale.id, "Refused");
    expect((await getAgreement(owner, sale.agreementId!)).view).toBe("cancelled");
  });

  it("is idempotent per payment key", async () => {
    const sale = await installment({ markup: 0n, downPayment: 0n, count: 2 });
    await confirmAgreement(owner, sale.agreementId!, false);
    const k = key();
    const [a, b] = await Promise.all([
      recordPayment(owner, { agreementId: sale.agreementId!, amount: 100_000n, method: "cash", idempotencyKey: k }),
      recordPayment(owner, { agreementId: sale.agreementId!, amount: 100_000n, method: "cash", idempotencyKey: k }),
    ]);
    expect(a.id).toBe(b.id);
    expect((await getAgreement(owner, sale.agreementId!)).paid).toBe(100_000n);
  });
});

describe("notifications, cash close, customers", () => {
  it("notifies overdue once per day and sends consented reminders", async () => {
    const settings = await getStoreSettings(owner);
    await updateStoreSettings(owner, { ...settings, name: "Test Store", reminders: true });
    const firstDue = addMonthsClamped(today, 1);
    const sale = await installment({ markup: 0n, downPayment: 0n, count: 2, firstDue });
    await confirmAgreement(owner, sale.agreementId!, false);
    const day = addDays(firstDue, 1);
    await runDailyJob(day);
    await runDailyJob(day);
    const overdue = (await listNotifications(owner)).filter((n) => n.kind === "overdue" && n.dedupeKey.endsWith(day));
    expect(overdue).toHaveLength(1);
    const queued = await adminQuery<{ status: string; template_key: string }>("select status, template_key from notification_outbox where tenant_id = $1", [t.tenantId]);
    expect(queued.length).toBeGreaterThan(0);
    expect(queued.every((q) => q.template_key === "late1" && q.status === "sent")).toBe(true);
  });

  it("closes the till with the expected amount and flags a difference", async () => {
    const [s] = await adminQuery<{ id: string }>("select id from cash_sessions where tenant_id = $1 and closed_at is null", [t.tenantId]);
    const result = await closeSession(owner, s.id, 0n, null);
    expect(result.expected > 100_000n).toBe(true);
    expect((await listNotifications(owner)).some((n) => n.kind === "cashDifference")).toBe(true);
    // No open till: cash is refused.
    await rejects(completeSale(owner, { branchId, type: "cash", method: "cash", lines: [{ variantId: cableVariant, qty: 1, discount: 0n }], idempotencyKey: key() }), "noCashSession");
  });

  it("merges a duplicate customer with their agreements and credit", async () => {
    const dup = (await createCustomer(owner, { fullName: "Test Customer 2", phone: "998900000001", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } }, true)) as { id: string };
    await mergeCustomers(owner, customerId, dup.id);
    expect((await getCustomer(owner, dup.id)).credit).toBe(500_000n);
    expect((await listAgreements(owner)).every((a) => a.customerId === dup.id)).toBe(true);
    customerId = dup.id;
  });

  it("reports agree with the ledger", async () => {
    const d = await dashboard(owner);
    const [{ open }] = await adminQuery<{ open: string }>(
      `select coalesce(sum(si.amount - coalesce((select sum(pa.amount) from payment_allocations pa where pa.item_id = si.id
         and not exists (select 1 from payment_reversals r where r.payment_id = pa.payment_id)), 0)), 0) as open
       from installment_schedule_items si join installment_agreements a on a.id = si.agreement_id
       where a.tenant_id = $1 and a.status in ('active', 'disputed')`,
      [t.tenantId],
    );
    expect(d.receivable).toBe(BigInt(open));
    expect(d.week).toHaveLength(7);
    const [{ total }] = await adminQuery<{ total: string }>("select coalesce(sum(total), 0) as total from sales where tenant_id = $1 and status <> 'cancelled'", [t.tenantId]);
    expect((await salesReport(owner, today, today)).total).toBe(BigInt(total));
    const c = await collectionsReport(owner, today, today);
    const [{ paid }] = await adminQuery<{ paid: string }>(
      "select coalesce(sum(amount), 0) as paid from payments p where tenant_id = $1 and method <> 'credit' and not exists (select 1 from payment_reversals r where r.payment_id = p.id)",
      [t.tenantId],
    );
    expect(c.total).toBe(BigInt(paid));
    expect((await receivablesReport(owner)).receivable).toBe(BigInt(open));
    // A name that starts like a formula is exported as text; negative amounts stay numbers.
    await adminQuery("update customers set full_name = '=' || full_name where tenant_id = $1", [t.tenantId]);
    const csv = await exportCsv(owner, "agreements", today, today);
    await adminQuery("update customers set full_name = substr(full_name, 2) where tenant_id = $1", [t.tenantId]);
    expect(csv.csv.split("\r\n").length).toBeGreaterThan(2);
    expect(csv.csv).toContain(",'=Test Customer");
    expect(csv.csv).not.toMatch(/,=Test/);
    const nobody = { ...owner, permissions: new Set<never>() };
    await rejects(exportCsv(nobody, "sales", today, today), "forbidden");
    await rejects(dashboard(nobody), "forbidden");
  });

  it("enforces the plan's branch limit", async () => {
    await createBranch(owner, "Second");
    await createBranch(owner, "Third");
    await rejects(createBranch(owner, "Fourth"), "planLimit");
  });
});

describe("tenant isolation of the ledger (FI-10)", () => {
  it("never shows or touches another store's agreements", async () => {
    const other = await createTenant();
    const stranger = await actor(other.userId, other.slug);
    const [a] = await listAgreements(owner);
    await rejects(getAgreement(stranger, a.id), "notFound");
    await rejects(recordPayment(stranger, { agreementId: a.id, amount: 1n, method: "card", idempotencyKey: key() }), "notFound");
    expect(await listAgreements(stranger)).toEqual([]);
  });

  it("keeps branch-scoped staff to their branches", async () => {
    const [other] = await adminQuery<{ id: string }>("select id from branches where tenant_id = $1 and id <> $2 limit 1", [t.tenantId, branchId]);
    const seller = await actor(await addMember(t.tenantId, [other.id]), t.slug);
    const [a] = await listAgreements(owner);
    await rejects(getAgreement(seller, a.id), "notFound");
  });
});

describe("customer portal and storefront", () => {
  it("opens with the phone check, locks after five misses and ends on revoke", async () => {
    const { path } = await issuePortalLink(owner, customerId);
    const [, , slug, token] = path.split("/");
    expect(await verifyPortal(slug, token, "0000")).toEqual({ ok: false, error: "wrongPhone" });
    const ok = await verifyPortal(slug, token, "0001");
    if (!ok.ok) throw new Error("portal check failed");
    const view = await portalView(slug, token, ok.cookie);
    expect(view?.customer.fullName).toBe("Test Customer 2");
    expect(view?.agreements.length).toBeGreaterThan(0);
    expect(JSON.stringify(view, (_, v) => (typeof v === "bigint" ? v.toString() : v))).not.toMatch(/cost|notes|998900000001/);
    expect(await portalView(slug, token, `${ok.cookie}x`)).toBeNull();
    // A suspended store's portal is closed too.
    const [{ status }] = await adminQuery<{ status: string }>("select status from tenants where id = $1", [t.tenantId]);
    await adminQuery("update tenants set status = 'suspended' where id = $1", [t.tenantId]);
    expect(await portalView(slug, token, ok.cookie)).toBeNull();
    expect(await verifyPortal(slug, token, "0001")).toEqual({ ok: false, error: "invalid" });
    await adminQuery("update tenants set status = $2 where id = $1", [t.tenantId, status]);
    const other = await createTenant();
    expect(await verifyPortal(other.slug, token, "0001")).toEqual({ ok: false, error: "invalid" });
    for (let i = 0; i < 4; i++) await verifyPortal(slug, token, "9999");
    expect(await verifyPortal(slug, token, "9999")).toEqual({ ok: false, error: "locked" });
    expect(await verifyPortal(slug, token, "0001")).toEqual({ ok: false, error: "locked" });
    // Misses keep counting across locks; the twentieth revokes the link for good.
    await adminQuery("update portal_tokens set failed_attempts = 19, locked_until = null where customer_id = $1 and revoked_at is null", [customerId]);
    expect(await verifyPortal(slug, token, "9999")).toEqual({ ok: false, error: "invalid" });
    expect(await verifyPortal(slug, token, "0001")).toEqual({ ok: false, error: "invalid" });
    await revokePortalLinks(owner, customerId);
    expect(await portalView(slug, token, ok.cookie)).toBeNull();
    expect(await verifyPortal(slug, token, "0001")).toEqual({ ok: false, error: "invalid" });
  });

  it("makes only a verified admin email a platform admin", () => {
    const was = env.PLATFORM_ADMIN_EMAILS;
    env.PLATFORM_ADMIN_EMAILS = "Admin@Example.test, ops@example.test";
    try {
      expect(isPlatformAdmin({ email: "admin@example.test", emailVerified: true })).toBe(true);
      expect(isPlatformAdmin({ email: "admin@example.test", emailVerified: false })).toBe(false);
      expect(isPlatformAdmin({ email: "seller@example.test", emailVerified: true })).toBe(false);
    } finally {
      env.PLATFORM_ADMIN_EMAILS = was;
    }
  });

  it("shows the storefront only when the store turns it on", async () => {
    expect(await storefront(t.slug)).toBeNull();
    const settings = await getStoreSettings(owner);
    await updateStoreSettings(owner, { ...settings, name: "Test Store", storefront: true });
    const shop = await storefront(t.slug);
    expect(shop?.items.map((i) => i.name)).toContain("Phone X");
    expect(JSON.stringify(shop, (_, v) => (typeof v === "bigint" ? v.toString() : v))).not.toMatch(/cost/i);
  });
});
