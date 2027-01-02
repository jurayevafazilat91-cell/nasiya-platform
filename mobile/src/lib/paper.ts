import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import { shareAsync } from "expo-sharing";
import type { useTranslations } from "use-intl";
import { formatDate, formatDateTime } from "@/lib/dates";
import { serialLabel } from "@/lib/imei";
import { formatUzs } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import type { TermsSnapshot } from "@/server/services/sales";
import type { Answer } from "~/lib/api";

// What leaves the app on paper or as a file. Names and notes are typed by people, so every text goes through esc().

type T<N extends "contract" | "sales" | "payments" | "common" | "mobile"> = ReturnType<typeof useTranslations<N>>;
const esc = (text: unknown) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const sum = (value: string | bigint) => `<b>${formatUzs(value)}</b>&nbsp;UZS`;
const row = (...cells: string[]) => `<tr>${cells.map((c, i) => `<td${i ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`;

const MARGIN = 42; // points, 15 mm
const sheet = (body: string) => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>
@page { margin: 15mm }
body { margin: 0; font: 12px/1.5 -apple-system, Roboto, "Segoe UI", sans-serif; color: #111 }
h1 { font-size: 17px; text-align: center; margin: 0 0 4px } h2 { font-size: 13px; margin: 18px 0 4px } p { margin: 4px 0 }
table { width: 100%; border-collapse: collapse } .lines td, .lines th { border: 1px solid #bbb; padding: 4px 7px } th { text-align: left }
tr { break-inside: avoid } td { vertical-align: top; padding: 4px 0 } .r { text-align: right } .c { text-align: center }
ul, ol { margin: 4px 0; padding-left: 20px } .gray { color: #666 } .hash { font-size: 9px; color: #888; word-break: break-all; margin-top: 26px }
.sign { display: flex; gap: 48px; margin-top: 54px; break-inside: avoid } .sign p { flex: 1; border-top: 1px solid #555; text-align: center; padding-top: 4px }
.receipt { max-width: 380px; margin: 0 auto } .receipt table { border-top: 1px dashed #999; margin-top: 10px; padding-top: 6px } .big { font-size: 22px; text-align: center; margin: 12px 0 }
</style></head><body>${body}</body></html>`;

// The same paper as the site's contract page: only what the customer agreed to, from the stored terms.
export function contractPaper({ agreement }: Answer<"agreement">, t: T<"contract">) {
  const s = agreement.termsSnapshot as TermsSnapshot;
  return sheet(`<h1>${esc(t("title", { number: s.number }))}</h1><p class="r gray">${esc([s.branch, formatDate(s.date)].filter(Boolean).join(" · "))}</p>
<h2>1. ${esc(t("parties"))}</h2><p>${esc(t("seller", { store: s.store.name, address: s.store.address || "—", phone: s.store.phone || "—" }))}</p>
<p>${esc(t("buyer", { name: s.customer.fullName, phone: formatPhone(s.customer.phone), address: s.customer.address || "—" }))}</p>
<h2>2. ${esc(t("subject"))}</h2><table class="lines">${s.lines.map((l) => row(esc(l.name), String(l.qty), sum(l.lineTotal))).join("")}</table>
<h2>3. ${esc(t("price"))}</h2><ul><li>${esc(t("cashPrice"))}: ${sum(s.cashPrice)}</li>
<li>${esc(t("markup"))}: ${sum(s.markup)} (${esc(t("markupPercent", { percent: s.overpaymentPercent, annual: s.annualMarkupPercent ?? "—" }))})</li>
<li>${esc(t("total"))}: ${sum(s.total)}</li><li>${esc(t("downPayment"))}: ${sum(s.downPayment)}</li><li>${esc(t("financed", { count: s.count }))}: ${sum(s.financed)}</li></ul>
<h2>4. ${esc(t("schedule"))}</h2><table class="lines"><tr><th>#</th><th class="r">${esc(t("dueDate"))}</th><th class="r">${esc(t("amount"))}</th></tr>
${s.schedule.map((i) => row(i.seq === 0 ? esc(t("down")) : String(i.seq), formatDate(i.dueDate), sum(i.amount))).join("")}</table>
<h2>5. ${esc(t("terms"))}</h2><ol>${(["term1", "term2", "term3", "term4"] as const).map((k) => `<li>${esc(t(k))}</li>`).join("")}</ol>
${s.warnings.length ? `<p><b>${esc(t("warnings"))}</b></p>` : ""}
<div class="sign"><p>${esc(t("sellerSign"))}</p><p>${esc(t("buyerSign"))}</p></div>
<p class="hash">${esc(s.templateVersion)} · SHA-256 ${esc(agreement.termsHash)}</p>`);
}

export const facts = (list: [string, string][]) => `<table>${list.map(([k, v]) => row(`<span class="gray">${esc(k)}</span>`, `<b>${esc(v)}</b>`)).join("")}</table>`;

// `list`: what the receipt on the screen says, line by line.
export const receiptPaper = (store: string, title: string, at: Date, total: bigint, lines: Answer<"sale">["lines"], list: [string, string][], t: T<"sales">, m: T<"mobile">) =>
  sheet(`<div class="receipt"><h1>${esc(store)}</h1><p class="c">${esc(title)}<br><span class="gray">${formatDateTime(at)}</span></p><p class="big">${sum(total)}</p>
${lines.length ? `<table>${lines.map((l) => row(`${esc(`${l.name} ${l.variant}`.trim())}<br><span class="gray">${esc([l.serial ? serialLabel(l.serial) : `${l.qty} × ${formatUzs(l.unitPrice)}`, l.warrantyMonths && t("warranty", { months: l.warrantyMonths }), l.returnId && t("statuses.returned")].filter(Boolean).join(" · "))}</span>`, sum(l.lineTotal))).join("")}</table>` : ""}
${facts(list)}<p class="c gray">${esc(m("notFiscal"))}</p></div>`);

const margins = { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN }; // iOS; Android reads @page

// Closing the phone's print window is no failure, but an iPhone reports it as one.
export const print = (html: string) => Print.printAsync({ html, margins }).catch((e) => {
  if (!/did not complete|cancel/i.test(String(e))) throw e;
});

const fresh = (name: string) => {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
};

export async function sharePdf(html: string, name: string) {
  const { uri } = await Print.printToFileAsync({ html, margins });
  const file = fresh(`${name}.pdf`);
  new File(uri).moveSync(file);
  await shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf" });
}

export async function shareCsv(name: string, csv: string) {
  const file = fresh(name);
  await file.write(csv);
  await shareAsync(file.uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text" });
}
