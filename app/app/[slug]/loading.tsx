import { getTranslations } from "next-intl/server";

// Skeleton of a store page: the hero half of the dark panel, then shimmering cards.
export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <div role="status">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="rounded-b-3xl bg-ink-950 px-4 pb-7 pt-8 sm:px-6">
        <div className="h-9 w-72 max-w-full animate-pulse rounded-xl bg-white/10" />
      </div>
      <div aria-hidden className="mt-4 grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-36 animate-shimmer rounded-2xl" />
        ))}
      </div>
      <div aria-hidden className="skeleton mt-4 h-72 animate-shimmer rounded-2xl" />
    </div>
  );
}
