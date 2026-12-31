import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, Uzs } from "@/components/data";
import { Avatar, Badge, Card, CardHeader, table } from "@/components/ui";
import { AGING, agingOf } from "@/lib/dashboard";
import { formatUzs, share } from "@/lib/money";
import { reminderText } from "@/lib/reminder";
import { receivablesReport } from "@/server/services/reports";
import { getStoreSettings } from "@/server/services/settings";
import { type Props, StackedBar, Stat, Stats } from "./parts";
import { Remind } from "./remind";

// One colour per age in the figures, the bar and the list.
const LATE = {
  d1_7: { look: "amber", tone: "amber", color: "bg-today" },
  d8_30: { look: "violet", tone: "violet", color: "bg-brand-500" },
  d31: { look: "red", tone: "pink", color: "bg-late" },
} as const;

export async function Debt({ member, base, slug }: Props) {
  const [t, a, r, { card }] = await Promise.all([getTranslations("reports"), getTranslations("agreements"), receivablesReport(member), getStoreSettings(member)]);
  return (
    <>
      <Stats>
        <Stat label={t("receivable")} note={`UZS · ${t("agreementCount", { count: r.activeAgreements })}`}>
          {formatUzs(r.receivable)}
        </Stat>
        <Stat label={t("overdue")} note={`UZS · ${t("ofPortfolio", { percent: share(r.overdue, r.receivable) })}`} look={r.overdue > 0n ? "bad" : "plain"}>
          {formatUzs(r.overdue)}
        </Stat>
        <Stat label={t("overdueAgreements")} note={t("ofAgreements", { percent: share(BigInt(r.overdueAgreements), BigInt(r.activeAgreements)) })}>
          {r.overdueAgreements} / {r.activeAgreements}
        </Stat>
        {AGING.map((age) => (
          <Stat key={age} label={t(`aging.${age}`)} note={`UZS · ${t("customerCount", { count: r.aging[age].customers })}`} look={r.aging[age].total > 0n ? LATE[age].look : "plain"}>
            {formatUzs(r.aging[age].total)}
          </Stat>
        ))}
      </Stats>
      {r.overdue > 0n && (
        <Card>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-[15px] font-normal text-soft">{t("agingTitle")}</h2>
            <p className="text-xs text-down">
              {t("overdueTotal")}: <span className="font-medium tabular-nums">{formatUzs(r.overdue)} UZS</span>
            </p>
          </div>
          <StackedBar parts={AGING.map((age) => ({ value: r.aging[age].total, color: LATE[age].color }))} />
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-dim">
            {AGING.map((age) => (
              <li key={age} className="flex items-center gap-2 tabular-nums">
                <span aria-hidden className={`size-2 rounded-full ${LATE[age].color}`} />
                {t(`aging.${age}`)} ({share(r.aging[age].total, r.overdue)}%)
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader title={t("worst")} subtitle={t("worstLead", { count: r.overdueAgreements })} />
        <div className={table.wrap}>
          <table className={`${table.table} min-w-0! max-sm:[&_:is(td,th)]:px-2`}>
            <thead>
              <tr>
                <th className={`${table.th} hidden mid:table-cell`}>№</th>
                <th className={`${table.th} max-sm:rounded-l-lg`}>{t("customer")}</th>
                <th className={`${table.th} hidden mid:table-cell`}>{t("daysLate")}</th>
                <th className={`${table.th} text-right`}>{t("overdueSum")}</th>
                <th className={`${table.th} text-right`}>
                  <span className="max-sm:sr-only">{t("action")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.worst.length === 0 && <EmptyRow colSpan={5}>{t("noOverdue")}</EmptyRow>}
              {r.worst.map((w) => {
                const age = agingOf(w.daysLate);
                const agreement = (
                  <Link href={`${base}/agreements/${w.id}`} className="rounded text-dim tabular-nums hover:text-white hover:underline">
                    №{w.number}
                  </Link>
                );
                const days = <Badge tone={LATE[age].tone}>{t("days", { count: w.daysLate })}</Badge>;
                return (
                  <tr key={w.id} className={table.row}>
                    <td className={`${table.td} hidden mid:table-cell`}>{agreement}</td>
                    <td className={table.td}>
                      <span className="flex items-center gap-3">
                        <span className="max-sm:hidden">
                          <Avatar name={w.customerName} size="sm" look={age === "d31" ? "bg-late text-white" : undefined} />
                        </span>
                        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                          <span className="font-medium">{w.customerName}</span>
                          {w.disputed && <Badge tone="amber">{a("views.disputed")}</Badge>}
                          <span className="flex basis-full items-center gap-2 text-xs mid:hidden">
                            {agreement} {days}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className={`${table.td} hidden mid:table-cell`}>{days}</td>
                    <td className={`${table.td} text-right text-down`}>
                      <Uzs value={w.overdue} strong />
                    </td>
                    <td className={`${table.td} text-right`}>
                      <Remind
                        slug={slug}
                        id={w.id}
                        name={w.customerName}
                        number={w.number}
                        phone={w.phone}
                        telegram={w.telegram}
                        text={reminderText(w.daysLate, { amount: String(w.due), dueDate: w.oldest, number: String(w.number), store: member.tenant.name }, card)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
