export const STATUS: Record<string, { label: string; tone: string }> = {
  PENDING: { label: "Qabul qilindi", tone: "bg-saffron/20 text-ink" },
  PAID: { label: "To'langan", tone: "bg-cobalt-soft text-cobalt" },
  SHIPPED: { label: "Yo'lda", tone: "bg-feruza/15 text-feruza" },
  DELIVERED: { label: "Yetkazildi", tone: "bg-feruza text-white" },
  CANCELLED: { label: "Bekor qilindi", tone: "bg-anor/10 text-anor" },
};
export const STATUSES = Object.keys(STATUS);

export const TIMELINE = ["PLACED", "SHIPPED", "DELIVERED"] as const;
/** How far along the timeline an order is (0..2), or -1 if cancelled. */
export function timelineStep(status: string) {
  if (status === "CANCELLED") return -1;
  return status === "DELIVERED" ? 2 : status === "SHIPPED" ? 1 : 0;
}

export function formatDate(d: Date | string) {
  const x = new Date(d);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(x.getDate())}.${p(x.getMonth() + 1)}.${x.getFullYear()}, ${p(x.getHours())}:${p(x.getMinutes())}`;
}
