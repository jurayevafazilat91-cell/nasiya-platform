import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { EmptyRow, Uzs } from "@/components/data";
import { Field, Form, Select, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader, table } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { requireAny } from "@/server/auth/session";
import { listSessions, sessionDetail } from "@/server/services/cash";
import { myBranches } from "@/server/services/catalog";
import { closeSessionAction, openSessionAction } from "./actions";

// Cash sessions (USER_FLOWS 12): open with a float, take cash, count and close; ?s= shows one.
export default async function CashPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const member = await requireAny(slug, "cash_session.open", "cash_session.close", "report.view");
  const can = (p: Parameters<typeof member.permissions.has>[0]) => member.permissions.has(p);
  const [t, sessions, branches] = await Promise.all([getTranslations("cash"), listSessions(member), myBranches(member)]);
  const mine = sessions.find((s) => !s.closedAt && s.cashierId === member.userId);
  const selectedId = sp.s && sessions.some((s) => s.id === sp.s) ? sp.s : mine?.id;
  const selected = selectedId ? await sessionDetail(member, selectedId) : null;
  const mayClose = (s: { cashierId: string; closedAt: Date | null }) => !s.closedAt && can("cash_session.close") && (s.cashierId === member.userId || can("staff.manage"));
  const base = `/app/${slug}/cash`;

  return (
    <>
      <PageHero title={t("title")} lead={mine ? t("openLead", { branch: mine.branchName }) : t("closedLead")} />
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {selected && (
            <Card>
              <CardHeader
                title={t("session", { cashier: selected.cashierName, branch: selected.branchName })}
                subtitle={`${formatDateTime(selected.openedAt)}${selected.closedAt ? ` — ${formatDateTime(selected.closedAt)}` : ""}`}
              />
              <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-inset p-3">
                  <dt className="text-xs text-dim">{t("float")}</dt>
                  <dd className="font-medium">
                    <Uzs value={selected.openingFloat} />
                  </dd>
                </div>
                <div className="rounded-xl bg-inset p-3">
                  <dt className="text-xs text-dim">{t("expected")}</dt>
                  <dd className="font-medium">
                    <Uzs value={selected.expectedAmount ?? selected.expectedNow} />
                  </dd>
                </div>
                <div className="rounded-xl bg-inset p-3">
                  <dt className="text-xs text-dim">{t("counted")}</dt>
                  <dd className="font-medium">{selected.countedAmount !== null ? <Uzs value={selected.countedAmount} /> : "—"}</dd>
                </div>
              </dl>
              <div className={table.wrap}>
                <table className={table.table}>
                  <thead>
                    <tr>
                      <th className={table.th}>{t("time")}</th>
                      <th className={table.th}>{t("kind")}</th>
                      <th className={`${table.th} text-right`}>{t("amount")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.movements.length === 0 && <EmptyRow colSpan={3}>{t("noMovements")}</EmptyRow>}
                    {selected.movements.map((m) => (
                      <tr key={m.id} className={table.row}>
                        <td className={`${table.td} whitespace-nowrap`}>{formatDateTime(m.createdAt)}</td>
                        <td className={table.td}>{t(`kinds.${m.kind}`)}</td>
                        <td className={`${table.td} text-right ${m.amount < 0n ? "text-down" : ""}`}>
                          <Uzs value={m.amount} strong />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {mayClose(selected) && (
                <Form action={closeSessionAction.bind(null, slug, selected.id)} className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <Field name="counted" label={t("countedInput")} inputMode="numeric" />
                  <Field name="note" label={t("note")} />
                  <Submit>{t("close")}</Submit>
                </Form>
              )}
            </Card>
          )}
          <Card>
            <CardHeader title={t("sessions")} />
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>{t("opened")}</th>
                    <th className={table.th}>{t("cashier")}</th>
                    <th className={table.th}>{t("branch")}</th>
                    <th className={`${table.th} text-right`}>{t("expected")}</th>
                    <th className={`${table.th} text-right`}>{t("difference")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.length === 0 && <EmptyRow colSpan={5}>{t("empty")}</EmptyRow>}
                  {sessions.map((s) => {
                    const diff = s.countedAmount !== null && s.expectedAmount !== null ? s.countedAmount - s.expectedAmount : null;
                    return (
                      <tr key={s.id} className={table.row}>
                        <td className={table.td}>
                          <Link href={`${base}?s=${s.id}`} className="font-medium whitespace-nowrap hover:underline" aria-current={s.id === selectedId ? "true" : undefined}>
                            {formatDateTime(s.openedAt)}
                          </Link>
                          {!s.closedAt && (
                            <Badge tone="green" dot>
                              {t("isOpen")}
                            </Badge>
                          )}
                        </td>
                        <td className={table.td}>{s.cashierName}</td>
                        <td className={table.td}>{s.branchName}</td>
                        <td className={`${table.td} text-right`}>
                          <Uzs value={s.expectedAmount ?? s.expectedNow} />
                        </td>
                        <td className={`${table.td} text-right ${diff && diff !== 0n ? "font-medium text-down" : ""}`}>{diff === null ? "—" : <Uzs value={diff} />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        {!mine && can("cash_session.open") && branches.length > 0 && (
          <Card className="h-fit">
            <CardHeader title={t("open")} subtitle={t("openHint")} />
            <Form action={openSessionAction.bind(null, slug)}>
              <Select name="branchId" label={t("branch")} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
              <Field name="openingFloat" label={t("float")} inputMode="numeric" defaultValue="0" />
              <Submit>{t("openSubmit")}</Submit>
            </Form>
          </Card>
        )}
      </div>
    </>
  );
}
