import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, addMonthsClamped, businessDate } from "@/lib/dates";
import { confirmAgreement } from "@/server/services/agreements";
import { askAssistant, QUESTIONS_A_DAY } from "@/server/services/assistant";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { createCustomer, deleteCustomer } from "@/server/services/customers";
import { recordPayment, reversePayment } from "@/server/services/payments";
import { readReceiptPhoto, RECEIPTS_A_DAY } from "@/server/services/receipt";
import { collectionsReport, periodTotals, salesReport } from "@/server/services/reports";
import { completeSale } from "@/server/services/sales";
import { actor, adminQuery, createTenant } from "../helpers";

const callAi = vi.hoisted(() => vi.fn());
vi.mock("@/server/ai/router", () => ({ callAi }));

let owner: Awaited<ReturnType<typeof actor>>;
let tenantId: string;
beforeEach(async () => {
  const t = await createTenant();
  tenantId = t.tenantId;
  owner = await actor(t.userId, t.slug);
  callAi.mockReset().mockResolvedValue({ ok: true, text: "answer", model: "test" });
});

describe("a free question to the assistant", () => {
  it("sends the store's own figures without names and phones, and keeps no text", async () => {
    await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CB", barcode: null, price: 3_000_000n, cost: 1n });
    const [variant] = await searchForSale(owner, "Cable");
    const { id: customerId } = (await createCustomer(owner, { fullName: "Testova Synthia", phone: "998900000077", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    const terms = { markup: 0n, downPayment: 0n, count: 3, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" as const };
    const sale = await completeSale(owner, { customerId, type: "installment", lines: [{ variantId: variant.variantId, qty: 1, discount: 0n }], idempotencyKey: randomUUID().replaceAll("-", ""), terms });
    await confirmAgreement(owner, sale.agreementId!, false);

    callAi.mockResolvedValue({ ok: true, text: "№1 qarzi 3 000 000 UZS", model: "test" });
    const reply = await askAssistant(owner, "Testovaning qarzi qancha? 90 000 00 77", "uz");
    expect(reply).toMatchObject({ ok: true, agreements: [{ id: sale.agreementId, number: 1, name: "Testova Synthia" }] });
    const [task, { user }, accept] = callAi.mock.calls[0];
    expect(task).toBe("chat");
    expect(user.replaceAll("\u00a0", " ")).toContain("All open debt: 3 000 000 UZS, 1 agreements");
    expect(user).toContain("№1 qarzi qancha?");
    expect(user.replaceAll("\u00a0", " ")).toContain("№1: whole debt left 3 000 000 UZS");
    expect(user).not.toMatch(/Testova|Synthia|0077|00 77/);
    expect(accept("Qarz 3 000 000 soʻm")).toBe(true);
    expect(accept("Qarz 3 500 000 soʻm")).toBe(false);
    const rows = await adminQuery("select diff from audit_logs where tenant_id = $1 and action = 'assistant.ask'", [tenantId]);
    expect(rows).toEqual([{ diff: null }]);
    await askAssistant(owner, "1-shartnoma boʻyicha qancha qarz qoldi?", "uz");
    expect(callAi.mock.calls[1][1].user.replaceAll("\u00a0", " ")).toContain("№1: whole debt left 3 000 000 UZS");
    // The answer comes in the language of the question, not of the site.
    await askAssistant(owner, "Сколько денег собрали за этот месяц", "uz");
    expect(callAi.mock.calls.map(([, { system }]) => /Answer in (\w+)/.exec(system)![1])).toEqual(["Uzbek", "Uzbek", "Russian"]);
  });

  it("hides the name of a deleted customer, and believes no sum the seller typed", async () => {
    await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CB", barcode: null, price: 1_000_000n, cost: 1n });
    const [variant] = await searchForSale(owner, "Cable");
    const { id: customerId } = (await createCustomer(owner, { fullName: "Synthov Testbek", phone: "998900000078", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    await completeSale(owner, { customerId, type: "cash", lines: [{ variantId: variant.variantId, qty: 1, discount: 0n }], idempotencyKey: randomUUID().replaceAll("-", ""), method: "cash" });
    expect(await deleteCustomer(owner, customerId)).toEqual({ erased: false });
    await askAssistant(owner, "Synthov Testbek №77 boʻyicha 99 000 000 soʻm qarzmi?", "uz");
    const [, { user }, accept] = callAi.mock.calls[0];
    expect(user).not.toMatch(/Synthov|Testbek/);
    expect(user).toContain("№77: no open agreement has this number");
    expect(accept("Ha, 99 000 000 soʻm.")).toBe(false);
    expect(accept("№77 boʻyicha ochiq shartnoma yoʻq.")).toBe(true);
  });

  it("tells periods, prices without the cost, and the payments of a named customer", async () => {
    await createProduct(owner, { name: "Demofon 15", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "128GB", sku: "D15", barcode: null, price: 3_000_000n, cost: 2_345_678n });
    const [variant] = await searchForSale(owner, "Demofon");
    const { id: customerId } = (await createCustomer(owner, { fullName: "Testova Synthia", phone: "998900000077", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    const terms = { markup: 300_000n, downPayment: 600_000n, count: 3, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" as const };
    const sale = await completeSale(owner, { customerId, type: "installment", lines: [{ variantId: variant.variantId, qty: 1, discount: 0n }], idempotencyKey: randomUUID().replaceAll("-", ""), terms });
    await confirmAgreement(owner, sale.agreementId!, false);
    const wrong = await recordPayment(owner, { agreementId: sale.agreementId!, amount: 111_000n, method: "cash", reference: null, note: null, idempotencyKey: randomUUID().replaceAll("-", "") });
    await reversePayment(owner, wrong.id, "typing mistake");

    await askAssistant(owner, "Testova qachon toʻlagan? Demofon narxi qancha?", "uz");
    const today = businessDate();
    const user = callAi.mock.calls[0][1].user.replaceAll("\u00a0", " ");
    expect(user).toContain(`№1: paid 600 000 UZS on ${today}, cash`);
    expect(user).toContain("№1: whole debt left 2 700 000 UZS, none of it is late or due today\n№1: paid so far 600 000 UZS of 3 300 000 UZS");
    expect(user).not.toContain("111 000");
    expect(user).toContain("Price of Demofon 15 128GB: 3 000 000 UZS");
    expect(user).toMatch(/This month so far \([^)]+\): sales 3 000 000 UZS, 1 sales, profit 654 322 UZS, instalment money collected 600 000 UZS/);
    expect(user).not.toMatch(/2 345 678|2345678|Testova|Synthia/);

    const range = { from: `${today.slice(0, 8)}01`, to: today };
    const [totals] = await periodTotals(owner, [range]);
    const [sold, money] = [await salesReport(owner, range.from, range.to), await collectionsReport(owner, range.from, range.to)];
    expect(totals).toEqual({ count: sold.count, total: sold.total, returned: sold.returned, margin: sold.margin, collected: money.total });
  });

  it("tells the late part of a debt from the rest", async () => {
    await createProduct(owner, { name: "Cable", brand: null, category: null, isSerialized: false, warrantyMonths: null }, { name: "", sku: "CB", barcode: null, price: 3_000_000n, cost: 1n });
    const [variant] = await searchForSale(owner, "Cable");
    const { id: customerId } = (await createCustomer(owner, { fullName: "Testova Synthia", phone: "998900000077", phone2: null, address: null, notes: null, consent: { telegram: false, sms: false } })) as { id: string };
    const terms = { markup: 0n, downPayment: 0n, count: 3, firstDue: addMonthsClamped(businessDate(), 1), downMethod: "cash" as const };
    const sale = await completeSale(owner, { customerId, type: "installment", lines: [{ variantId: variant.variantId, qty: 1, discount: 0n }], idempotencyKey: randomUUID().replaceAll("-", ""), terms });
    await confirmAgreement(owner, sale.agreementId!, false);
    const due = (day: string) => adminQuery("update installment_schedule_items set due_date = $1 where agreement_id = $2 and seq = 1", [day, sale.agreementId]);
    const told = async () => {
      callAi.mockClear();
      await askAssistant(owner, "1-shartnoma qarzi qancha?", "uz");
      return callAi.mock.calls[0][1].user.replaceAll("\u00a0", " ");
    };
    await due(addDays(businessDate(), -9));
    expect(await told()).toContain("№1: whole debt left 3 000 000 UZS, of it only 1 000 000 UZS is late, by 9 days, the other 2 000 000 UZS is not due yet");
    await due(businessDate());
    expect(await told()).toContain("of it only 1 000 000 UZS is due today, the other 2 000 000 UZS is not due yet");
  });

  it("reads a receipt, records nothing, and has a limit of its own", async () => {
    callAi.mockResolvedValue({ ok: true, text: '{"kind":"paid","amount":"500 000,00","date":"2026-12-28"}', model: "test" });
    expect(await readReceiptPhoto(owner, new Uint8Array([0xff, 0xd8, 0xff]))).toEqual({ kind: "paid", amount: "500000", date: "2026-12-28" });
    const [task, { image, user }, accept] = callAi.mock.calls[0];
    expect([task, image, user]).toEqual(["receipt", "data:image/jpeg;base64,/9j/", "Read this receipt."]);
    expect(accept("I think it is 500 000")).toBe(false);
    expect(await adminQuery("select action, diff from audit_logs where tenant_id = $1 and action like 'assistant%'", [tenantId])).toEqual([{ action: "assistant.receipt", diff: null }]);
    expect(await adminQuery("select 1 from payments where tenant_id = $1", [tenantId])).toEqual([]);
    for (let i = 1; i < RECEIPTS_A_DAY; i++) await readReceiptPhoto(owner, new Uint8Array(3));
    await expect(readReceiptPhoto(owner, new Uint8Array(3))).rejects.toMatchObject({ code: "assistantLimit" });
    expect(await askAssistant(owner, "?", "uz")).toMatchObject({ ok: true });
  });

  it("stops at the day's limit of the store, also for questions at the same moment", async () => {
    for (let i = 0; i < QUESTIONS_A_DAY - 5; i++) await askAssistant(owner, "?", "ru");
    const many = await Promise.allSettled(Array.from({ length: 15 }, () => askAssistant(owner, "?", "ru")));
    expect(many.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    await expect(askAssistant(owner, "?", "ru")).rejects.toMatchObject({ code: "assistantLimit" });
    expect(callAi).toHaveBeenCalledTimes(QUESTIONS_A_DAY);
  });
});
