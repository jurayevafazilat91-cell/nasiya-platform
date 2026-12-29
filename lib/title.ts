import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

// The page's name in the browser's tab and history; the root layout adds the product's name.
export const titled = (key: Parameters<Awaited<ReturnType<typeof getTranslations<never>>>>[0]) => async (): Promise<Metadata> => ({ title: (await getTranslations())(key) });
