import "server-only";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import type { FormState } from "@/lib/validation";
import { ServiceError } from "@/server/services/context";

// Shared by the store's server actions: an expected refusal (ServiceError) becomes the form's
// message; anything else is a bug and goes to the error boundary.
export function failed(e: unknown, values?: FormState["values"]): FormState {
  if (e instanceof ServiceError) return { error: e.code, values };
  throw e;
}

// Detail pages: a record that does not exist (or is not this member's to see) is a 404 page.
export async function found<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (e) {
    if (e instanceof ServiceError && e.code === "notFound") notFound();
    throw e;
  }
}

export async function attempt(slug: string, change: () => Promise<unknown>, done: FormState, values?: FormState["values"]): Promise<FormState> {
  try {
    await change();
  } catch (e) {
    return failed(e, values);
  }
  revalidatePath(`/app/${slug}`, "layout");
  return done;
}
