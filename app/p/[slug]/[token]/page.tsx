import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { AGREEMENT_TONE, PublicShell, Uzs } from "@/components/data";
import { Field, Form, Submit } from "@/components/form";
import { Badge, Card, CardHeader } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/dates";
import { PORTAL_COOKIE, portalView } from "@/server/services/portal";
import { checkPortalAction } from "./actions";

// The token is in the URL: never index it, never send it on as a referrer.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

const ITEM_TONE = { paid: "green", partially_paid: "blue", overdue: "pink", due: "amber", upcoming: "gray" } as const;

// Customer portal (PRD H-2): the customer's own agreements, schedules and payments, read-only.
export default async function PortalPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  const cookie = (await cookies()).get(PORTAL_COOKIE)?.value;
  const [t, a, view] = await Promise.all([getTranslations("portal"), getTranslations("agreements"), portalView(slug, token, cookie)]);

  if (!view) {
    return (
      <PublicShell kicker={t("kicker")} title={t("checkTitle")} lead={t("checkLead")}>
        <Card className="mx-auto max-w-md">
          <Form action={checkPortalAction.bind(null, slug, token)}>
            <Field name="last4" label={t("last4")} inputMode="numeric" autoComplete="off" hint={t("last4Hint")} />
            <Submit>{t("check")}</Submit>
          </Form>
        </Card>
      </PublicShell>
    );
  }

  const { store } = view;
  return (
    <PublicShell
      kicker={store.name}
      title={t("hello", { name: view.customer.fullName })}
      lead={[store.phone, store.address, store.telegram].filter(Boolean).join(" · ") || undefined}
    >
      {view.agreements.length === 0 && <Card>{t("none")}</Card>}
      {view.agreements.map((x) => (
        <Card key={x.id}>
          <CardHeader
            title={a("number", { number: x.number })}
            action={
              <Badge tone={AGREEMENT_TONE[x.view]} dot>
                {a(`views.${x.view}`)}
              </Badge>
            }
          />
          <dl className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-muted px-4 py-3">
              <dt className="text-xs text-slate-500">{a("total")}</dt>
              <dd className="font-bold">
                <Uzs value={x.total} />
              </dd>
            </div>
            <div className="rounded-xl bg-muted px-4 py-3">
              <dt className="text-xs text-slate-500">{a("paid")}</dt>
              <dd className="font-bold">
                <Uzs value={x.paid} />
              </dd>
            </div>
            <div className="rounded-xl bg-muted px-4 py-3">
              <dt className="text-xs text-slate-500">{a("remaining")}</dt>
              <dd className={`font-bold ${x.overdue > 0n ? "text-rose-600" : ""}`}>
                <Uzs value={x.total - x.paid} />
              </dd>
            </div>
          </dl>
          <h3 className="mb-2 text-sm font-bold">{a("schedule")}</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {x.schedule.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                <span className="tabular-nums">
                  {i.seq === 0 ? a("down") : `${i.seq}.`} {formatDate(i.dueDate)}
                </span>
                <span className="flex items-center gap-2">
                  <Uzs value={i.amount} />
                  <Badge tone={ITEM_TONE[i.status]}>{a(`itemStatus.${i.status}`)}</Badge>
                </span>
              </li>
            ))}
          </ul>
          {x.payments.length > 0 && (
            <>
              <h3 className="mt-4 mb-2 text-sm font-bold">{a("payments")}</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {x.payments.map((p) => (
                  <li key={p.number} className={`flex justify-between gap-3 py-2 ${p.reversed ? "text-slate-400 line-through" : ""}`}>
                    <span>
                      №{p.number} · {formatDateTime(p.receivedAt)}
                    </span>
                    <Uzs value={p.amount} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      ))}
      <p className="text-center text-xs text-slate-500">{t("footer")}</p>
    </PublicShell>
  );
}
