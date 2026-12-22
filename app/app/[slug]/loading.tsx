import { getTranslations } from "next-intl/server";

// Skeleton of a store page: its title, then shimmering cards.
export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <div role="status">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="skeleton h-9 w-64 max-w-full animate-shimmer rounded-lg lg:-mt-13" />
      <div aria-hidden className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-32 animate-shimmer rounded-[14px]" />
        ))}
      </div>
      <div aria-hidden className="skeleton mt-3 h-72 animate-shimmer rounded-[14px]" />
    </div>
  );
}
