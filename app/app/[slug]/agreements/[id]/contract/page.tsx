import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Uzs } from "@/components/data";
import { PrintButton } from "@/components/print-button";
import { formatDate } from "@/lib/dates";
import { titled } from "@/lib/title";
import { formatPhone } from "@/lib/validation";
import { found } from "@/server/actions";
import { requireMember } from "@/server/auth/session";
import { getAgreement } from "@/server/services/agreements";
import type { TermsSnapshot } from "@/server/services/sales";

export const generateMetadata = titled("agreements.title");

// The printable contract (PRD E-3), rendered only from the stored terms snapshot, so it always
// shows what the customer agreed to. Template text is a draft for counsel review (R4).
export default async function ContractPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const member = await requireMember(slug);
  const [t, data] = await Promise.all([getTranslations("contract"), found(getAgreement(member, id))]);
  const s = data.agreement.termsSnapshot as TermsSnapshot;
  const cell = "border border-slate-300 px-2 py-1";

  return (
    <article className="paper mx-auto mt-4 max-w-3xl rounded-[14px] p-8 text-[13px] leading-relaxed print:mt-0 print:max-w-none print:rounded-none print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link href={`/app/${slug}/agreements/${id}`} className="text-sm font-bold hover:underline">
          ← {t("back")}
        </Link>
        <PrintButton label={t("print")} />
      </div>
      <h1 className="text-center text-lg font-bold">{t("title", { number: s.number })}</h1>
      <p className="mt-1 flex justify-between text-slate-600">
        {/* Contracts from before 2026-12-23 name the store's branch (D-029). */}
        <span>{s.branch}</span>
        <span>{formatDate(s.date)}</span>
      </p>

      <h2 className="mt-5 font-bold">1. {t("parties")}</h2>
      <p>{t("seller", { store: s.store.name, address: s.store.address || "—", phone: s.store.phone || "—" })}</p>
      <p>{t("buyer", { name: s.customer.fullName, phone: formatPhone(s.customer.phone), address: s.customer.address || "—" })}</p>

      <h2 className="mt-4 font-bold">2. {t("subject")}</h2>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td className={cell}>{l.name}</td>
              <td className={`${cell} text-center`}>{l.qty}</td>
              <td className={`${cell} text-right`}>
                <Uzs value={l.lineTotal} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-4 font-bold">3. {t("price")}</h2>
      <ul className="list-disc pl-5">
        <li>
          {t("cashPrice")}: <Uzs value={s.cashPrice} strong />
        </li>
        <li>
          {t("markup")}: <Uzs value={s.markup} strong /> ({t("markupPercent", { percent: s.overpaymentPercent, annual: s.annualMarkupPercent ?? "—" })})
        </li>
        <li>
          {t("total")}: <Uzs value={s.total} strong />
        </li>
        <li>
          {t("downPayment")}: <Uzs value={s.downPayment} strong />
        </li>
        <li>
          {t("financed", { count: s.count })}: <Uzs value={s.financed} strong />
        </li>
      </ul>

      <h2 className="mt-4 font-bold">4. {t("schedule")}</h2>
      <table className="mt-1 w-full border-collapse">
        <thead>
          <tr>
            <th className={cell}>#</th>
            <th className={cell}>{t("dueDate")}</th>
            <th className={cell}>{t("amount")}</th>
          </tr>
        </thead>
        <tbody>
          {s.schedule.map((i) => (
            <tr key={i.seq}>
              <td className={`${cell} text-center`}>{i.seq === 0 ? t("down") : i.seq}</td>
              <td className={`${cell} text-center`}>{formatDate(i.dueDate)}</td>
              <td className={`${cell} text-right`}>
                <Uzs value={i.amount} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-4 font-bold">5. {t("terms")}</h2>
      <ol className="list-decimal space-y-1 pl-5">
        <li>{t("term1")}</li>
        <li>{t("term2")}</li>
        <li>{t("term3")}</li>
        <li>{t("term4")}</li>
      </ol>
      {s.warnings.length > 0 && <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-2">{t("warnings")}</p>}

      <div className="mt-10 grid grid-cols-2 gap-10">
        <p className="border-t border-slate-400 pt-1 text-center">{t("sellerSign")}</p>
        <p className="border-t border-slate-400 pt-1 text-center">{t("buyerSign")}</p>
      </div>
      <p className="mt-8 text-[10px] break-all text-slate-400">
        {s.templateVersion} · SHA-256 {data.agreement.termsHash}
      </p>
    </article>
  );
}
