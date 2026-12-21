"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale } from "@/i18n/request";
import { type FormState, parseForm, slug, storeInput } from "@/lib/validation";
import { auth } from "@/server/auth/auth";
import { requireUser } from "@/server/auth/session";
import { createTenantForOwner, isSlugTaken, SlugTakenError, StaffAccountError } from "@/server/services/tenancy";

export async function setLocale(formData: FormData) {
  const locale = formData.get("locale");
  if (isLocale(locale)) {
    (await cookies()).set("locale", locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  revalidatePath("/", "layout"); // the header in the root layout shows the session
  redirect("/");
}

// Slugs are public URLs, so telling whether one is taken reveals nothing private.
export async function checkSlugTaken(value: string) {
  const parsed = slug.safeParse(value);
  return parsed.success && (await isSlugTaken(parsed.data));
}

// Creates a store for the signed-in user (after sign-up, or another store later) and opens it.
export async function createStore(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = parseForm(storeInput, formData);
  if (!parsed.ok) return parsed.state;
  const t = await getTranslations("signUp");
  try {
    await createTenantForOwner({
      userId: user.id,
      storeName: parsed.data.storeName,
      slug: parsed.data.slug,
      branchName: t("defaultBranch"),
    });
  } catch (e) {
    if (e instanceof SlugTakenError) return { fieldErrors: { slug: "slugTaken" }, values: parsed.values };
    if (e instanceof StaffAccountError) return { error: "staffNoStores" };
    throw e;
  }
  revalidatePath("/", "layout"); // the header may still show the signed-out state after sign-up
  redirect(`/app/${parsed.data.slug}`);
}
