import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { agreements, productVariants, regulatoryParameters, scheduleItems } from "@/db/schema";
import { addDays, addMonthsClamped, businessDate } from "@/lib/dates";
import { withCheckDigit } from "@/lib/imei";
import { withContext } from "@/server/db";
import { agreementOverdue, agreementPaid, balances, confirmAgreement, getAgreement, nextDue, owed, setDisputed } from "@/server/services/agreements";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { inTenant, ServiceError } from "@/server/services/context";
import { createCustomer, deleteCustomer, getCustomer, listCustomers, mergeCustomers } from "@/server/services/customers";
import { getPayment, insertPayment, recordPayment, refundCredit, reversePayment, setReconciled } from "@/server/services/payments";
import { issuePortalLink, portalView, revokePortalLinks, verifyPortal } from "@/server/services/portal";
import { runDailyJob } from "@/server/services/reminders";
import { cancelInstallmentSale, completeSale, getSale, returnSaleLines, termsHash } from "@/server/services/sales";
import { collectionsReport, dashboard, dueCalendar, dueRows, exportCsv, quarterReport, receivablesReport, salesReport } from "@/server/services/reports";
import { getStoreSettings, pq294Rules, updateStoreSettings } from "@/server/services/settings";
import { actor, adminQuery, createTenant, expectPgError } from "../helpers";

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
let phoneVariant: string;
let cableVariant: string;
let customerId: string;
const today = businessDate();

async function variantOf(productId: string) {
  const [v] = await withContext({ tenantId: t.tenantId }, (tx) => tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, productId)));
  return v.id;
}

const installment = ({ customerId: buyer = customerId, ...terms }: Partial<{ customerId: string; markup: bigint; downPayment: bigint; count: number; firstDue: string }> = {}) =>
  completeSale(owner, {
    customerId: buyer,
    type: "installment",
    lines: [{ variantId: phoneVariant, serial: imei(), qty: 1, discount: 0n }],
    idempotencyKey: key(),
    terms: { markup: 600_000n, downPayment: 600_000n, count: 3, firstDue: addMonthsClamped(today, 1), downMethod: "cash", ...terms },
  });

beforeAll(async () => {
  t = await createTenant();
  owner = await actor(t.userId, t.slug);
  const phone = await createProduct(
    owner,
    { name: "Phone X", brand: "Acme", category: "Phones", isSerialized: true, warrantyMonths: 12 },
    { name: "128GB", sku: "PX-128", barcode: null, price: 3_000_000n, cost: 2_000_000n },
  );
  phoneVariant = await variantOf(phone.id);
  const cable = await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CB-1", barcode: "4780000000017", price: 50_000n, cost: 20_000n });
  cableVariant = await variantOf(cable.id);
  const c = await createCustomer(owner, { fullName: "Test Customer", phone: "998900000001", phone2: null, address: null, notes: null, consent: { telegram: true, sms: true } });
  customerId = (c as { id: string }).id;
});

describe("cash sales", () => {
  const sell = (line: { variantId: string; serial?: string; qty?: number; discount?: bigint }, method: "cash" | "card" = "card") =>
    completeSale(owner, { type: "cash", method, lines: [{ qty: 1, discount: 0n, ...line }], idempotencyKey: key() });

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
      completeSale(owner, { type: "cash", method: "card", lines: [code, ` ${code}`].map((serial) => ({ variantId: phoneVariant, serial, qty: 1, discount: 0n })), idempotencyKey: key() }),
      "serialRepeated",
    );
    const phone = await getSale(owner, (await sell({ variantId: phoneVariant, serial: ` ${code} ` })).id);
    expect(phone.lines.map((l) => l.serial)).toEqual([code]);
    const laptop = await getSale(owner, (await sell({ variantId: phoneVariant, serial: "C02XK-1" })).id);
    expect(laptop.lines.map((l) => l.serial)).toEqual(["C02XK-1"]);
    const cable = await getSale(owner, (await sell({ variantId: cableVariant, serial: code, qty: 2 })).id);
    expect(cable.lines.map((l) => [l.serial, l.qty])).toEqual([[null, 2]]);
  });

  it("warns when a serial number was sold before, until the seller confirms that very number", async () => {
    const code = `sn-${key().slice(0, 12)}`;
    const phone = (serial: string, resold?: string[]) =>
      completeSale(owner, { type: "cash", method: "cash", lines: [{ variantId: phoneVariant, serial, qty: 1, discount: 0n }], idempotencyKey: key(), resold });
    const sold = (sale: { id: string }, serial = code) => ({ code: "serialSold", data: [{ serial, saleId: sale.id, number: expect.any(Number), date: today }] });

    const first = await phone(code);
    const { sale } = await getSale(owner, first.id);
    await expect(phone(code)).rejects.toMatchObject(sold(first));
    await expect(phone(code.toUpperCase())).rejects.toMatchObject(sold(first, code.toUpperCase()));
    await rejects(phone(code, ["another"]), "serialSold");
    await rejects(completeSale(owner, { type: "cash", method: "cash", lines: [code, code.toUpperCase()].map((serial) => ({ variantId: phoneVariant, serial, qty: 1, discount: 0n })), idempotencyKey: key() }), "serialRepeated");

    // The refusals took no receipt number, and the audit names what was sold again.
    const again = await phone(code, [code]);
    expect((await getSale(owner, again.id)).sale.number).toBe(sale.number + 1);
    const [log] = await adminQuery<{ diff: { resold: string[] } }>("select diff from audit_logs where tenant_id = $1 and action = 'sale.create' and object_id = $2", [t.tenantId, again.id]);
    expect(log.diff.resold).toEqual([code]);
    await expect(phone(code)).rejects.toMatchObject(sold(again)); // the latest sale is named
  });

  it("sells a returned or cancelled device again without a question", async () => {
    const serial = imei();
    const line = { variantId: phoneVariant, serial, qty: 1, discount: 0n };
    const cash = () => completeSale(owner, { type: "cash", method: "cash", lines: [line], idempotencyKey: key() });
    const { id } = await cash();
    await returnSaleLines(owner, id, [(await getSale(owner, id)).lines[0].id], "Faulty");
    const credit = await completeSale(owner, { customerId, type: "installment", lines: [line], idempotencyKey: key(), terms: { markup: 0n, downPayment: 0n, count: 3, firstDue: addMonthsClamped(today, 1), downMethod: "cash" } });
    await rejects(cash(), "serialSold");
    await cancelInstallmentSale(owner, credit.id, "Mistake");
    await cash();

    // Another store may have the same number.
    const other = await createTenant();
    const stranger = await actor(other.userId, other.slug);
    await createProduct(stranger, { name: "Phone", brand: null, category: null, isSerialized: true, warrantyMonths: null }, { name: "", sku: "O-1", barcode: null, price: 1n, cost: 1n });
    const [{ variantId }] = await searchForSale(stranger, "O-1");
    await completeSale(stranger, { type: "cash", method: "cash", lines: [{ ...line, variantId }], idempotencyKey: key() });
  });

  it("lets only one of two simultaneous sales have a serial number", async () => {
    for (let round = 0; round < 5; round++) {
      const lines = [{ variantId: phoneVariant, serial: imei(), qty: 1, discount: 0n }];
      const both = await Promise.allSettled([1, 2].map(() => completeSale(owner, { type: "cash", method: "cash", lines, idempotencyKey: key() })));
      expect(both.map((r) => (r.status === "fulfilled" ? "sold" : r.reason.code)).sort()).toEqual(["serialSold", "sold"]);
    }
  });

  it("sells once per idempotency key (FI-8)", async () => {
    const input = { type: "cash" as const, method: "cash" as const, lines: [{ variantId: cableVariant, qty: 1, discount: 0n }], idempotencyKey: key() };
    const [a, b] = await Promise.all([completeSale(owner, input), completeSale(owner, input)]);
    expect(a.id).toBe(b.id);
    expect([a.replay, b.replay].sort()).toEqual([false, true]);
    expect(await adminQuery("select id from sales where tenant_id = $1 and idempotency_key = $2", [t.tenantId, input.idempotencyKey])).toHaveLength(1);
  });

  it("refuses a used key when the cart changed after the first answer was lost", async () => {
    const sale = { type: "cash" as const, method: "cash" as const, lines: [{ variantId: cableVariant, qty: 1, discount: 0n }], idempotencyKey: key() };
    const first = await completeSale(owner, sale);
    expect(await completeSale(owner, sale)).toMatchObject({ id: first.id, replay: true });
    await rejects(completeSale(owner, { ...sale, lines: [{ variantId: cableVariant, qty: 2, discount: 0n }] }), "keyReused");
    await rejects(completeSale(owner, { ...sale, customerId }), "keyReused");
    const terms = { markup: 0n, downPayment: 0n, count: 3, firstDue: addMonthsClamped(today, 1), downMethod: "cash" as const };
    const credit = { customerId, type: "installment" as const, lines: [{ variantId: phoneVariant, serial: imei(), qty: 1, discount: 0n }], idempotencyKey: key(), terms };
    const agreement = await completeSale(owner, credit);
    expect(await completeSale(owner, credit)).toEqual({ ...agreement, replay: true });
    await rejects(completeSale(owner, { ...credit, terms: { ...terms, count: 6 } }), "keyReused");
    const down = { ...credit, lines: [{ ...credit.lines[0], serial: imei() }], idempotencyKey: key(), terms: { ...terms, downPayment: 100_000n } };
    await completeSale(owner, down);
    expect(await completeSale(owner, down)).toMatchObject({ replay: true });
    await rejects(completeSale(owner, { ...down, terms: { ...down.terms, downMethod: "card" } }), "keyReused");
  });

  it("limits every discount to the store's setting", async () => {
    await sell({ variantId: cableVariant, discount: 2_500n }); // 5%, the default limit
    await rejects(sell({ variantId: cableVariant, discount: 2_501n }), "discountLimit");
    // The rest of this suite gives bigger discounts, which the store allows from here on.
    await updateStoreSettings(owner, { ...(await getStoreSettings(owner)), name: "Test Store", discountLimitPercent: 100 });
  });

  it("records a fully discounted sale", async () => {
    const sale = await sell({ variantId: cableVariant, discount: 50_000n }, "cash");
    expect((await getSale(owner, sale.id)).sale.total).toBe(0n);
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
    expect(stored.terms_snapshot).not.toHaveProperty("branch");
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
    await rejects(refundCredit(owner, { customerId, amount: 1n, method: "cash", reason: "test", idempotencyKey: key() }), "creditInsufficient");
  });

  it("refunds credit and refuses to overpay from credit", async () => {
    await recordPayment(owner, { agreementId, amount: 2_400_000n, method: "card", idempotencyKey: key() }); // 1 500 000 open → 900 000 credit
    expect((await getCustomer(owner, customerId)).credit).toBe(900_000n);
    // A resubmitted refund (same key) pays out once (FI-8).
    const refund = { customerId, amount: 400_000n, method: "cash" as const, reason: "Customer asked", idempotencyKey: key() };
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

  it("refuses a used key for a different payment or refund instead of showing the first one", async () => {
    const sale = await installment({ markup: 0n, downPayment: 0n, count: 2 });
    await confirmAgreement(owner, sale.agreementId!, false);
    const payment = { agreementId: sale.agreementId!, amount: 100_000n, method: "cash" as const, idempotencyKey: key() };
    await recordPayment(owner, payment);
    await rejects(recordPayment(owner, { ...payment, amount: 200_000n }), "keyReused");
    await rejects(recordPayment(owner, { ...payment, method: "card" }), "keyReused");
    await recordPayment(owner, { ...payment, amount: 3_000_000n, idempotencyKey: key() });
    const refund = { customerId, amount: 40_000n, method: "cash" as const, reason: "Overpaid", idempotencyKey: key() };
    const first = await refundCredit(owner, refund);
    expect(await refundCredit(owner, refund)).toMatchObject({ id: first.id, replay: true });
    await rejects(refundCredit(owner, { ...refund, amount: 60_000n }), "keyReused");
    await refundCredit(owner, { ...refund, amount: 60_000n, idempotencyKey: key() });
  });

  it("does not cancel a sale while a payment on it is being recorded", async () => {
    const sale = await installment({ markup: 0n, downPayment: 0n, count: 2 });
    const id = sale.agreementId!;
    await confirmAgreement(owner, id, false);
    let cancelling: Promise<unknown> | undefined;
    await inTenant(owner, async (tx) => {
      await tx.select().from(agreements).where(eq(agreements.id, id)).for("update");
      await insertPayment(tx, owner, { agreementId: id, customerId, amount: 100_000n, method: "cash", idempotencyKey: key() });
      cancelling = cancelInstallmentSale(owner, sale.id, "Changed their mind").catch((e: unknown) => e);
      await new Promise((resolve) => setTimeout(resolve, 300)); // it now waits for the agreement
    });
    expect(await cancelling).toMatchObject({ code: "paymentsExist" });
    expect((await getAgreement(owner, id)).agreement.status).toBe("active");
  });
});

describe("reminders, customers, reports", () => {
  it("sends consented reminders once", async () => {
    const settings = await getStoreSettings(owner);
    await updateStoreSettings(owner, { ...settings, name: "Test Store", reminders: true });
    const firstDue = addMonthsClamped(today, 1);
    const sale = await installment({ markup: 0n, downPayment: 0n, count: 2, firstDue });
    await confirmAgreement(owner, sale.agreementId!, false);
    const day = addDays(firstDue, 1);
    await runDailyJob(day);
    await runDailyJob(day);
    const queued = await adminQuery<{ status: string; template_key: string }>("select status, template_key from notification_outbox where tenant_id = $1", [t.tenantId]);
    expect(queued.length).toBeGreaterThan(0);
    expect(queued.every((q) => q.template_key === "late1" && q.status === "sent")).toBe(true);
  });

  it("finds a customer by either phone number", async () => {
    const c = (await createCustomer(owner, { fullName: "Two Phones", phone: "998900000071", phone2: "998900000072", address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    for (const q of ["90 000 00 71", "+998 90 000 00 72"]) expect((await listCustomers(owner, { q })).map((x) => x.id), q).toEqual([c.id]);
  });

  it("merges a duplicate customer with their agreements and credit", async () => {
    const dup = (await createCustomer(owner, { fullName: "Test Customer 2", phone: "998900000001", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } }, true)) as { id: string };
    await mergeCustomers(owner, customerId, dup.id);
    expect((await getCustomer(owner, dup.id)).credit).toBe(500_000n);
    const owners = await adminQuery<{ customer_id: string }>("select distinct customer_id from installment_agreements where tenant_id = $1", [t.tenantId]);
    expect(owners).toEqual([{ customer_id: dup.id }]);
    customerId = dup.id;
  });

  it("deletes a customer: erased without sales, hidden with them, refused while money is open", async () => {
    const add = async (phone: string) => ((await createCustomer(owner, { fullName: "To Delete", phone, phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string }).id;
    const listed = async (id: string) => (await listCustomers(owner)).some((c) => c.id === id);

    const unused = await add("998900000077");
    await issuePortalLink(owner, unused);
    expect(await deleteCustomer(owner, unused)).toEqual({ erased: true });
    await rejects(getCustomer(owner, unused), "notFound");

    const buyer = await add("998900000077"); // the phone is free again
    const sale = await completeSale(owner, { customerId: buyer, type: "cash", method: "cash", lines: [{ variantId: cableVariant, serial: null, qty: 1, discount: 0n }], idempotencyKey: key() });
    const { path } = await issuePortalLink(owner, buyer);
    expect(await deleteCustomer(owner, buyer)).toEqual({ erased: false });
    expect(await listed(buyer)).toBe(false);
    expect((await getSale(owner, sale.id)).customerName).toBe("To Delete");
    expect((await verifyPortal(t.slug, path.split("/").at(-1)!, "0077")).ok).toBe(false);
    await rejects(completeSale(owner, { customerId: buyer, type: "cash", method: "cash", lines: [{ variantId: cableVariant, serial: null, qty: 1, discount: 0n }], idempotencyKey: key() }), "notFound");
    await rejects(deleteCustomer(owner, buyer), "notFound");

    const debtor = await add("998900000077");
    const { id: saleId, agreementId } = await installment({ customerId: debtor, downPayment: 0n });
    await rejects(deleteCustomer(owner, debtor), "customerHasDebt");
    await confirmAgreement(owner, agreementId!, true);
    await rejects(deleteCustomer(owner, debtor), "customerHasDebt");
    await recordPayment(owner, { agreementId: agreementId!, amount: 3_700_000n, method: "cash", idempotencyKey: key() });
    await rejects(deleteCustomer(owner, debtor), "customerHasCredit");
    await refundCredit(owner, { customerId: debtor, amount: 100_000n, method: "cash", reason: "test", idempotencyKey: key() });
    expect(await deleteCustomer(owner, debtor)).toEqual({ erased: false });
    expect((await getSale(owner, saleId)).customerName).toBe("To Delete");

    const other = await createTenant();
    const kept = await add("998900000078");
    await rejects(deleteCustomer(await actor(other.userId, other.slug), kept), "notFound");
    expect(await listed(kept)).toBe(true);
  });

  it("brings a deleted customer back when a reversed payment opens the debt again", async () => {
    const { id } = (await createCustomer(owner, { fullName: "Back Again", phone: "998900000079", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    const { agreementId } = await installment({ customerId: id, downPayment: 0n });
    await confirmAgreement(owner, agreementId!, true);
    const payment = await recordPayment(owner, { agreementId: agreementId!, amount: 3_600_000n, method: "cash", idempotencyKey: key() });
    await deleteCustomer(owner, id);
    await reversePayment(owner, payment.id, "Mistake");
    expect((await listCustomers(owner)).map((c) => c.id)).toContain(id);
    await rejects(deleteCustomer(owner, id), "customerHasDebt");
  });

  it("merges a customer while a payment, a reversal, a refund, a cancellation or a bank check of theirs runs", { timeout: 30_000 }, async () => {
    const person = async () => ((await createCustomer(owner, { fullName: "Busy", phone: "998900000080", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } }, true)) as { id: string }).id;
    const pay = (agreementId: string, amount: bigint) => recordPayment(owner, { agreementId, amount, method: "cash", idempotencyKey: key() });
    const during = {
      payment: async (a: string) => () => pay(a, 100_000n),
      reversal: async (a: string) => { const p = await pay(a, 3_700_000n); return () => reversePayment(owner, p.id, "Mistake"); },
      refund: async (a: string, from: string) => { await pay(a, 3_700_000n); return () => refundCredit(owner, { customerId: from, amount: 100_000n, method: "cash", reason: "Asked", idempotencyKey: key() }); },
      bankCheck: async (a: string) => { const ids = [(await pay(a, 100_000n)).id, (await pay(a, 100_000n)).id]; return () => setReconciled(owner, ids, null, true); },
      cancellation: async (_: string, __: string, sale: string) => () => cancelInstallmentSale(owner, sale, "Mistake"),
    };
    for (const [name, prepare] of Object.entries(during)) {
      for (let round = 0; round < 3; round++) {
        const [from, into] = [await person(), await person()];
        const sale = await installment({ customerId: from, downPayment: 0n });
        await confirmAgreement(owner, sale.agreementId!, true);
        const act = await prepare(sale.agreementId!, from, sale.id);
        const [did, merged] = await Promise.allSettled([act(), mergeCustomers(owner, from, into)]);
        expect(merged.status, name).toBe("fulfilled");
        // After the merge the old profile has no credit to refund; everything else goes through.
        if (did.status === "rejected") expect([name, did.reason.code]).toEqual(["refund", "creditInsufficient"]);
      }
    }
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
  });

  it("exports a cancelled agreement without a debt", async () => {
    const sale = await installment({ downPayment: 0n });
    await adminQuery("update installment_schedule_items set due_date = $2 where agreement_id = $1 and seq = 1", [sale.agreementId, addDays(today, -1)]);
    const row = async () => {
      const [head, ...rows] = (await exportCsv(owner, "agreements", today, today)).csv.replace("\uFEFF", "").trim().split("\r\n").map((l) => l.split(","));
      const { number } = (await getAgreement(owner, sale.agreementId!)).agreement;
      return Object.fromEntries(rows.find((r) => r[0] === String(number))!.map((v, i) => [head[i], v]));
    };
    expect(await row()).toMatchObject({ remaining: "3600000", overdue: "1200000" });
    await cancelInstallmentSale(owner, sale.id, "Mistake");
    expect(await row()).toMatchObject({ status: "cancelled", total: "3600000", remaining: "0", overdue: "0" });
  });

  it("warns above 250 times the BHM of the day, which no store can change", async () => {
    const { bhm } = await inTenant(owner, (tx) => pq294Rules(tx, today));
    const warnings = async (price: bigint) => {
      const { id } = await createProduct(owner, { name: "Dear thing", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: key(), barcode: null, price, cost: 1n });
      const terms = { markup: 0n, downPayment: 0n, count: 2, firstDue: addMonthsClamped(today, 1), downMethod: "cash" as const };
      const sale = await completeSale(owner, { customerId, type: "installment", lines: [{ variantId: await variantOf(id), qty: 1, discount: 0n }], idempotencyKey: key(), terms });
      return (await getAgreement(owner, sale.agreementId!)).agreement.warnings;
    };
    expect(await warnings(bhm * 250n)).toEqual([]);
    expect(await warnings(bhm * 250n + 1n)).toEqual(["priceCap"]);
    await expectPgError(inTenant(owner, (tx) => tx.update(regulatoryParameters).set({ value: 1n })), "42501");
  });

  it("takes the BHM in force on the date and never guesses one", async () => {
    const bhmOn = async (date: string) => (await inTenant(owner, (tx) => pq294Rules(tx, date))).bhm;
    await adminQuery("insert into regulatory_parameters values ('bhm', '2999-01-01', 999, 'test', 'test') on conflict do nothing");
    expect(await bhmOn("2026-09-01")).toBe(440_000n);
    expect(await bhmOn("2999-01-01")).toBe(999n);
    await rejects(bhmOn("2026-08-31"), "bhmMissing");
  });
});

describe("tenant isolation of the ledger (FI-10)", () => {
  it("never shows or touches another store's agreements", async () => {
    const other = await createTenant();
    const stranger = await actor(other.userId, other.slug);
    const [a] = await adminQuery<{ id: string }>("select id from installment_agreements where tenant_id = $1 limit 1", [t.tenantId]);
    await rejects(getAgreement(stranger, a.id), "notFound");
    await rejects(recordPayment(stranger, { agreementId: a.id, amount: 1n, method: "card", idempotencyKey: key() }), "notFound");
    expect((await dueCalendar(stranger)).agreements).toEqual([]);
    expect((await dashboard(stranger)).pendingAgreements).toEqual([]);
  });
});

describe("customer portal", () => {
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
});

describe("reports (PRD J)", () => {
  let store: Actor;
  let kettle: string;
  let lamp: string;
  const line = (variantId: string, qty = 1) => ({ variantId, qty, discount: 0n });
  const person = async (fullName: string, phone: string) => ((await createCustomer(store, { fullName, phone, phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string }).id;
  const cashSale = (lines: ReturnType<typeof line>[], buyer?: string) => completeSale(store, { type: "cash", method: "cash", customerId: buyer, lines, idempotencyKey: key() });
  // One instalment of 300 000 that fell due the given number of days ago.
  async function late(buyer: string, days: number) {
    const terms = { markup: 0n, downPayment: 0n, count: 1, firstDue: addDays(today, 5), downMethod: "cash" as const };
    const { agreementId } = await completeSale(store, { type: "installment", customerId: buyer, lines: [line(kettle)], idempotencyKey: key(), terms });
    await confirmAgreement(store, agreementId!, false);
    await adminQuery("update installment_schedule_items set due_date = $2 where agreement_id = $1", [agreementId, addDays(today, -days)]);
    return agreementId!;
  }
  const pay = (agreementId: string, amount: bigint, method: "cash" | "card" | "transfer") => recordPayment(store, { agreementId, amount, method, idempotencyKey: key() });

  beforeAll(async () => {
    const own = await createTenant();
    store = await actor(own.userId, own.slug);
    const add = async (name: string, sku: string, price: bigint, cost: bigint) => {
      const { id } = await createProduct(store, { name, brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku, barcode: null, price, cost });
      const [v] = await withContext({ tenantId: own.tenantId }, (tx) => tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, id)));
      return v.id;
    };
    kettle = await add("Kettle", "RK-1", 300_000n, 200_000n);
    lamp = await add("Lamp", "RL-1", 100_000n, 90_000n);
  });

  it("is empty for a new store", async () => {
    expect(await salesReport(store, today, today)).toMatchObject({ count: 0, net: 0n, margin: 0n, revenue: 0n, positions: 0, byType: [], topProducts: [] });
    expect(await collectionsReport(store, today, today)).toMatchObject({ total: 0n, byMethod: [], listed: { all: { count: 0, total: 0n } } });
    expect(await receivablesReport(store)).toMatchObject({ overdue: 0n, worst: [] });
  });

  it("names the buyer of a day's only sale and leaves out goods that came back", async () => {
    const yesterday = addDays(today, -1);
    const buyer = await person("Day Buyer", "998900000081");
    const old = await cashSale([line(kettle)], buyer);
    await adminQuery("update sales set created_at = created_at - interval '1 day' where id = $1", [old.id]);
    await cashSale([line(lamp, 2)]);
    const back = await cashSale([line(kettle)]);
    const [item] = (await getSale(store, back.id)).lines;
    await returnSaleLines(store, back.id, [item.id], "Faulty");

    const r = await salesReport(store, addDays(today, -2), today);
    expect(r).toMatchObject({ count: 3, subtotal: 800_000n, returned: 300_000n, net: 500_000n, revenue: 500_000n, margin: 120_000n, positions: 2 });
    expect(r.topProducts.map((p) => [p.name, p.qty, p.revenue])).toEqual([["Kettle", 1, 300_000n], ["Lamp", 2, 200_000n]]);
    expect(r.byDay.map((d) => [d.day, d.count, d.total])).toEqual([[addDays(today, -2), 0, 0n], [yesterday, 1, 300_000n], [today, 2, 500_000n]]);
    expect(r.byDay[1].customerName).toBe("Day Buyer");
  });

  it("adds up a quarter's turnover and its instalment share (J-4)", async () => {
    const own = await createTenant();
    const shop = await actor(own.userId, own.slug);
    await createProduct(shop, { name: "Fridge", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "RF-1", barcode: null, price: 1_000_000n, cost: 1n });
    const [{ variantId }] = await searchForSale(shop, "RF-1");
    const { id: buyer } = (await createCustomer(shop, { fullName: "Quarter", phone: "998900000083", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    const at = (table: "sales" | "sale_returns", column: "id" | "sale_id", id: string, time: string) => adminQuery(`update ${table} set created_at = $2 where ${column} = $1`, [id, time]);
    const sell = async (qty: number, time: string, markup?: bigint) => {
      const lines = [{ variantId, qty, discount: 0n }];
      const sale = await completeSale(shop, markup === undefined
        ? { type: "cash", method: "cash", lines, idempotencyKey: key() }
        : { customerId: buyer, type: "installment", lines, idempotencyKey: key(), terms: { markup, downPayment: 0n, count: 3, firstDue: addMonthsClamped(today, 1), downMethod: "cash" } });
      await at("sales", "id", sale.id, time);
      return sale.id;
    };
    const day = "2026-11-15";
    expect(await quarterReport(shop, day)).toEqual([
      { from: "2026-10-01", to: "2026-12-31", turnover: 0n, installment: 0n, notice: "ok", applyBy: "2027-01-20" },
      { from: "2026-07-01", to: "2026-09-30", turnover: 0n, installment: 0n, notice: "ok", applyBy: "2026-10-20" },
    ]);

    // Midnight in Tashkent is 19:00 UTC of the day before.
    await sell(7, "2026-09-30T18:59:59Z");
    await sell(200, "2026-09-30T19:00:00Z");
    await sell(250, "2026-12-31T18:59:59Z", 50_000_000n); // the markup is part of the sale
    await sell(900, "2026-12-31T19:00:00Z");
    await cancelInstallmentSale(shop, await sell(90, "2026-11-01T10:00:00Z", 0n), "Mistake");
    expect(await quarterReport(shop, day)).toMatchObject([
      { turnover: 500_000_000n, installment: 300_000_000n, notice: "near" },
      { turnover: 7_000_000n, installment: 0n, notice: "ok" },
    ]);

    // Goods that came back count on the day they came back, as in the other reports.
    const extra = await sell(1, "2026-11-02T10:00:00Z");
    expect(await quarterReport(shop, day)).toMatchObject([{ turnover: 501_000_000n, notice: "over" }, {}]);
    await returnSaleLines(shop, extra, [(await getSale(shop, extra)).lines[0].id], "Faulty");
    await at("sale_returns", "sale_id", extra, "2026-11-03T10:00:00Z");
    expect(await quarterReport(shop, day)).toMatchObject([{ turnover: 500_000_000n, notice: "near" }, {}]);
  });

  it("splits the money by method so that the parts are the total", async () => {
    const agreement = await late(await person("Payer", "998900000082"), 3);
    await pay(agreement, 50_000n, "card");
    await pay(agreement, 20_000n, "transfer");
    const wrong = await pay(agreement, 30_000n, "cash");
    await pay(agreement, 10_000n, "cash");
    await reversePayment(store, wrong.id, "Mistake");

    const r = await collectionsReport(store, today, today);
    expect(r.byMethod).toEqual([{ method: "card", total: 50_000n }, { method: "transfer", total: 20_000n }, { method: "cash", total: 10_000n }]);
    expect(r).toMatchObject({ total: 80_000n, reversed: { count: 1, total: 30_000n } });
    expect(r.listed).toMatchObject({ all: { count: 3, total: 80_000n }, cash: { count: 1, total: 10_000n }, unreconciled: { count: 2, total: 70_000n } });

    // Received yesterday, reversed today: yesterday keeps the money, today gives it back.
    await adminQuery("update payments set created_at = created_at - interval '1 day' where id = $1", [wrong.id]);
    expect(await collectionsReport(store, addDays(today, -1), addDays(today, -1))).toMatchObject({ total: 30_000n, byMethod: [{ method: "cash", total: 30_000n }], listed: { all: { count: 0, total: 0n } } });
    expect(await collectionsReport(store, today, today)).toMatchObject({ total: 50_000n });
  });

  it("takes returned goods off the cash sales on the day they came back", async () => {
    const sale = await completeSale(store, { type: "cash", method: "transfer", lines: [line(kettle), line(lamp)], idempotencyKey: key() });
    const { lines } = await getSale(store, sale.id);
    const back = (price: bigint) => returnSaleLines(store, sale.id, [lines.find((l) => l.lineTotal === price)!.id], "Faulty");
    const transfers = async (day: string) => (await collectionsReport(store, day, day)).cashSales.find((s) => s.method === "transfer")?.total;
    expect(await transfers(today)).toBe(400_000n);
    await back(300_000n);
    expect(await transfers(today)).toBe(100_000n);
    await back(100_000n);
    expect(await transfers(today)).toBeUndefined();
    // Sold yesterday, returned today: yesterday keeps the money, today gives it back.
    await adminQuery("update sales set created_at = created_at - interval '1 day' where id = $1", [sale.id]);
    expect(await transfers(addDays(today, -1))).toBe(400_000n);
    expect(await transfers(today)).toBe(-400_000n);
  });

  it("groups late debts by age, counting each customer once", async () => {
    const before = (await receivablesReport(store)).aging.d1_7; // the payer above
    const twice = await person("Late Twice", "998900000083");
    await late(twice, 7);
    await late(twice, 1);
    await late(twice, 8);
    const oldest = await late(await person("Late Long", "998900000084"), 31);
    await pay(oldest, 100_000n, "cash");

    const { aging, worst, overdue } = await receivablesReport(store);
    expect([aging.d1_7.total - before.total, aging.d1_7.customers - before.customers]).toEqual([600_000n, 1]);
    expect([aging.d8_30.total, aging.d8_30.customers]).toEqual([300_000n, 1]);
    expect([aging.d31.total, aging.d31.customers]).toEqual([200_000n, 1]);
    expect(aging.d1_7.total + aging.d8_30.total + aging.d31.total).toBe(overdue);
    expect(worst.find((w) => w.id === oldest)).toMatchObject({ customerName: "Late Long", daysLate: 31, overdue: 200_000n, due: 200_000n, telegram: false, disputed: false });
  });
});

describe("today at a glance (PRD B-1)", () => {
  let store: Actor;
  let variant: string;
  let person: string;

  // An agreement whose instalments fall on the given days from today (moved there after the sale,
  // because a sale's first instalment is always in the future).
  async function due(days: number[], { confirm = true } = {}) {
    const sale = await completeSale(store, {
      customerId: person,
      type: "installment",
      lines: [{ variantId: variant, qty: 1, discount: 0n }],
      idempotencyKey: key(),
      terms: { markup: 0n, downPayment: 0n, count: days.length, firstDue: addDays(today, 5), downMethod: "cash" },
    });
    if (confirm) await confirmAgreement(store, sale.agreementId!, false);
    for (const [i, d] of days.entries()) {
      await adminQuery("update installment_schedule_items set due_date = $3 where agreement_id = $1 and seq = $2", [sale.agreementId, i + 1, addDays(today, d)]);
    }
    return sale.agreementId!;
  }
  const pay = (agreementId: string, amount: bigint, method: "cash" | "card" = "card") => recordPayment(store, { agreementId, amount, method, idempotencyKey: key() });
  const dueList = (limit = 8) => inTenant(store, (tx) => dueRows(tx, today, 3, limit));
  const listed = async () => (await dueList()).items.map((i) => [i.id, i.amount, i.days]);

  beforeAll(async () => {
    const own = await createTenant();
    store = await actor(own.userId, own.slug);
    const product = await createProduct(store, { name: "Kettle", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "K-1", barcode: null, price: 300_000n, cost: 200_000n });
    [{ id: variant }] = await withContext({ tenantId: own.tenantId }, (tx) => tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.productId, product.id)));
    person = ((await createCustomer(store, { fullName: "Due Customer", phone: "998900000077", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string }).id;
  });

  it("is empty for a new store", async () => {
    expect(await dueList()).toEqual({ total: 0, items: [] });
    expect(await dashboard(store)).toMatchObject({ salesTotal: 0n, collected: 0n, cash: 0n, receivable: 0n, overdue: 0n, pendingAgreements: [] });
  });

  it("counts cash in and out, also below zero", async () => {
    const line = { variantId: variant, qty: 1, discount: 0n };
    const sale = await completeSale(store, { type: "cash", method: "cash", lines: [line], idempotencyKey: key() });
    await completeSale(store, { type: "cash", method: "card", lines: [line], idempotencyKey: key() });
    expect((await dashboard(store)).cash).toBe(300_000n);

    const agreement = await due([40]);
    const cash = await pay(agreement, 100_000n, "cash");
    await pay(agreement, 50_000n, "card");
    expect(await dashboard(store)).toMatchObject({ cash: 400_000n, collected: 150_000n });
    await reversePayment(store, cash.id, "Mistake");
    expect(await dashboard(store)).toMatchObject({ cash: 300_000n, collected: 50_000n });

    // Yesterday's sale comes back today: more cash goes out than came in.
    await adminQuery("update sales set created_at = created_at - interval '1 day' where id = $1", [sale.id]);
    const [item] = (await getSale(store, sale.id)).lines;
    await returnSaleLines(store, sale.id, [item.id], "Faulty");
    expect((await dashboard(store)).cash).toBe(-300_000n);

    // Credit handed back in cash.
    await pay(agreement, 350_000n, "card"); // 250 000 open → 100 000 credit
    await refundCredit(store, { customerId: person, amount: 100_000n, method: "cash", reason: "Asked", idempotencyKey: key() });
    expect((await dashboard(store)).cash).toBe(-400_000n);
  });

  it("lists who has to pay: one row per agreement, the longest overdue first", async () => {
    const late = await due([-40, -10, 20]);
    await pay(late, 30_000n);
    const todays = await due([0, 30]);
    const soon = await due([3, 33]);
    await due([4]); // more than three days ahead
    const waiting = await due([-5], { confirm: false }); // takes no payments yet
    expect(await listed()).toEqual([
      [late, 170_000n, 40], // two late instalments of 100 000 less the part paid
      [todays, 150_000n, 0],
      [soon, 150_000n, -3],
    ]);
    expect(await dueList(1)).toMatchObject({ total: 3, items: [{ customerName: "Due Customer", disputed: false }] });
    expect(await dashboard(store)).toMatchObject({ overdue: 170_000n, overdueAgreements: 1, pendingAgreements: [{ id: waiting, customerName: "Due Customer" }] });

    await setDisputed(store, late, true);
    expect((await dueList()).items[0]).toMatchObject({ id: late, disputed: true });
    // The oldest instalment is paid: the second one leads.
    await pay(late, 70_000n);
    expect((await listed())[0]).toEqual([late, 100_000n, 10]);
    await pay(late, 100_000n);
    expect((await listed()).map((r) => r[0])).toEqual([todays, soon]);
  });

  it("puts payments on the calendar: what is due as one bar, each later one on its day, paid ones on the day of the payment", async () => {
    const id = await due([-70, -10, -3, 20]); // four of 75 000
    const day = (n: number) => addDays(today, n);
    // Without a day: the ones around today, as the page opens. Otherwise the fifteen that begin on it.
    const of = async (agreement = id, first?: string) => (await dueCalendar(store, first)).agreements.find((a) => a.id === agreement);
    const bars = async (agreement = id, first?: string) => (await of(agreement, first))?.payments.map((p) => [p.seq, p.amount, p.dueDate, p.paidOn]);
    expect(await of()).toMatchObject({ customerName: "Due Customer", phone: "998900000077", phoneText: "+998 90 000 00 77", product: "Kettle", count: 4, disputed: false, telegram: false });
    expect(await bars()).toEqual([[1, 225_000n, day(-70), null]]);
    // In later days too it says what has to be paid first; in earlier ones the debt is the whole of it.
    expect(await bars(id, day(10))).toEqual([[1, 225_000n, day(-70), null], [4, 75_000n, day(20), null]]);
    expect(await bars(id, day(-60))).toEqual([[1, 225_000n, day(-70), null]]);
    expect(await bars(id, day(-80))).toEqual([[1, 225_000n, day(-70), null]]);
    expect(await bars(id, day(-100))).toBeUndefined(); // before it was due
    expect(await bars(id, day(21))).toBeUndefined();

    const first = await pay(id, 100_000n); // the first instalment and a part of the second
    expect(await bars()).toEqual([[1, 75_000n, day(-70), today], [2, 125_000n, day(-10), null]]);
    expect(await bars(id, day(10))).toEqual([[2, 125_000n, day(-10), null], [4, 75_000n, day(20), null]]);
    await adminQuery("update payments set created_at = created_at - interval '2 days' where id = $1", [first.id]);
    await pay(id, 200_000n); // the rest in one go: one bar for the day
    expect(await bars()).toEqual([[1, 75_000n, day(-70), day(-2)], [4, 200_000n + 25_000n, day(-10), today]]);
    // A payment that was taken back is not a payment.
    await reversePayment(store, first.id, "Mistake");
    expect((await bars())!.filter((b) => b[3] === day(-2))).toEqual([]);

    expect(await bars(await due([0]))).toEqual([[1, 300_000n, today, null]]);
    const later = await due([100]);
    expect(await bars(later)).toBeUndefined();
    expect(await bars(later, day(90))).toEqual([[1, 300_000n, day(100), null]]);
    expect(await bars(await due([5], { confirm: false }))).toBeUndefined();
    const longAgo = await due([-5]);
    const old = await pay(longAgo, 300_000n);
    await adminQuery("update payments set created_at = created_at - interval '100 days' where id = $1", [old.id]);
    expect(await bars(longAgo)).toBeUndefined();
    expect(await bars(longAgo, day(-105))).toEqual([[1, 300_000n, day(-5), day(-100)]]);

    const c = await dueCalendar(store);
    const month = `${today.slice(0, 8)}01`;
    expect([c.from, c.to]).toEqual([addMonthsClamped(month, -1), addDays(addMonthsClamped(month, 3), -1)]);
  });

  it("leaves a paid down payment off the calendar", async () => {
    const sale = await completeSale(store, {
      customerId: person,
      type: "installment",
      lines: [{ variantId: variant, qty: 1, discount: 0n }],
      idempotencyKey: key(),
      terms: { markup: 0n, downPayment: 100_000n, count: 1, firstDue: addDays(today, 5), downMethod: "cash" },
    });
    await confirmAgreement(store, sale.agreementId!, true);
    expect((await dueCalendar(store, today)).agreements.find((a) => a.id === sale.agreementId)!.payments.map((p) => p.amount)).toEqual([200_000n]);
  });

  it("gives the same figures for all agreements at once as for each on its own", async () => {
    const partly = await due([-20, -5, 0, 25]);
    await pay(partly, 100_000n);
    const undone = await pay(partly, 60_000n);
    await reversePayment(store, undone.id, "Mistake");
    await pay(await due([-3, 27]), 300_000n); // all of it
    await due([12]); // nothing yet
    const { together, apart } = await inTenant(store, async (tx) => {
      const b = balances(tx, today);
      return {
        together: await tx.select({ id: b.id, paid: b.paid, overdue: b.overdue, next: sql<string | null>`${b.nextDue}::text` }).from(b).orderBy(b.id),
        apart: await tx.select({ id: agreements.id, paid: agreementPaid, overdue: agreementOverdue(today), next: sql<string | null>`${nextDue}::text` }).from(agreements).where(owed).orderBy(agreements.id),
      };
    });
    expect(together.length).toBeGreaterThan(5);
    expect(together).toEqual(apart);
    expect(together.find((b) => b.id === partly)).toMatchObject({ paid: 100_000n, overdue: 50_000n, next: addDays(today, -5) });
    const d = await dashboard(store);
    expect([d.overdue, d.overdueAgreements, d.agreements]).toEqual([apart.reduce((s, a) => s + a.overdue, 0n), apart.filter((a) => a.overdue > 0n).length, apart.length]);
  });

  // The calendar used to stop at 2 000 instalments, the oldest first: a large store did not see who pays today.
  it("hides nobody behind thousands of old debts", async () => {
    const [old, todays, soon] = [await due([-300]), await due([0]), await due([3])];
    await adminQuery(`set session_replication_role = replica;
      insert into installment_schedule_items (tenant_id, agreement_id, seq, due_date, amount)
      select tenant_id, agreement_id, 100 + n, due_date, 1 from installment_schedule_items, generate_series(1, 2100) n where agreement_id = '${old}'`);
    const { agreements: shown } = await dueCalendar(store);
    const amounts = (id: string) => shown.find((a) => a.id === id)?.payments.map((p) => p.amount);
    expect([amounts(old), amounts(todays), amounts(soon)]).toEqual([[302_100n], [300_000n], [300_000n]]);
  });
});
