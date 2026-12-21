import { AlertTriangle, Banknote, Bell, Boxes, CalendarClock } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Uzs } from "@/components/data";
import { Form, Submit } from "@/components/form";
import { PageHero } from "@/components/page-hero";
import { Card } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { requireMember } from "@/server/auth/session";
import { listNotifications } from "@/server/services/notifications";
import { markAllReadAction } from "./actions";

const ICONS = { dueToday: CalendarClock, overdue: AlertTriangle, lowStock: Boxes, cashDifference: Banknote } as const;

// In-app notifications (PRD H-1): made by the daily job and by cash closes.
export default async function NotificationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const [t, list] = await Promise.all([getTranslations("notifications"), listNotifications(member)]);
  const base = `/app/${slug}`;
  const unread = list.filter((n) => !n.readAt).length;
  const linkOf = (kind: string, data: Record<string, string | number>) =>
    kind === "lowStock" ? `${base}/inventory` : kind === "cashDifference" ? `${base}/cash?s=${data.sessionId}` : `${base}/agreements?view=overdue`;

  return (
    <>
      <PageHero
        title={t("title")}
        lead={t("lead", { count: unread })}
        actions={
          unread > 0 && (
            <Form action={markAllReadAction.bind(null, slug)} className="">
              <Submit compact>{t("markAllRead")}</Submit>
            </Form>
          )
        }
      />
      <Card className="mt-4">
        {list.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-sm text-slate-500">
            <Bell aria-hidden className="size-4" />
            {t("empty")}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((n) => {
              const data = (n.data ?? {}) as Record<string, string | number>;
              const Icon = ICONS[n.kind as keyof typeof ICONS] ?? Bell;
              return (
                <li key={n.id} className="flex items-start gap-3 py-3">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${n.readAt ? "bg-muted text-slate-400" : "bg-brand-50 text-brand-700"}`}>
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={linkOf(n.kind, data)} className={`text-sm hover:underline ${n.readAt ? "text-slate-600" : "font-bold"}`}>
                      {t(`kinds.${n.kind}`, { count: Number(data.count ?? 0) })}
                    </Link>
                    {data.amount !== undefined && (
                      <p className="text-sm">
                        <Uzs value={String(data.amount)} />
                      </p>
                    )}
                    <p className="text-xs text-slate-500">{formatDateTime(n.createdAt)}</p>
                  </div>
                  {!n.readAt && <span className="sr-only">{t("unread")}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
