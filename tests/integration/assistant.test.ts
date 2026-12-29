import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addMonthsClamped, businessDate } from "@/lib/dates";
import { confirmAgreement } from "@/server/services/agreements";
import { askAssistant, QUESTIONS_A_DAY } from "@/server/services/assistant";
import { createProduct, searchForSale } from "@/server/services/catalog";
import { createCustomer, deleteCustomer } from "@/server/services/customers";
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

  it("stops at the day's limit of the store, also for questions at the same moment", async () => {
    for (let i = 0; i < QUESTIONS_A_DAY - 5; i++) await askAssistant(owner, "?", "ru");
    const many = await Promise.allSettled(Array.from({ length: 15 }, () => askAssistant(owner, "?", "ru")));
    expect(many.filter((r) => r.status === "fulfilled")).toHaveLength(5);
    await expect(askAssistant(owner, "?", "ru")).rejects.toMatchObject({ code: "assistantLimit" });
    expect(callAi).toHaveBeenCalledTimes(QUESTIONS_A_DAY);
  });
});
