"use client";

import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use, useActionState } from "react";
import type { FormState } from "@/lib/validation";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const FormContext = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });

// A form driven by useActionState. The action returns message keys: `error` and field errors from
// the "errors" namespace, `notice` as a full key. Submitted values come back to refill the fields.
export function Form({ action, children }: { action: Action; children: ReactNode }) {
  const [state, formAction, pending] = useActionState(action, {});
  const t = useTranslations();
  return (
    <form action={formAction} noValidate className="space-y-4">
      <FormContext value={{ state, pending }}>
        {state.error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
            {t(`errors.${state.error}`)}
          </p>
        )}
        {state.notice && (
          <p role="status" className="rounded-md bg-brand-50 px-3 py-2 text-sm text-brand-800">
            {t(state.notice)}
          </p>
        )}
        {children}
      </FormContext>
    </form>
  );
}

export function Field({
  name,
  label,
  type = "text",
  autoComplete,
  hint,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
}) {
  const { state } = use(FormContext);
  const t = useTranslations("errors");
  const error = state.fieldErrors?.[name];
  const value = state.values?.[name];
  const id = `field-${name}`;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-stone-700">
        {label}
      </label>
      <input
        key={value}
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base shadow-xs outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 aria-invalid:border-red-500"
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-red-700">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-sm text-stone-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function Submit({ children }: { children: ReactNode }) {
  const { pending } = use(FormContext);
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="w-full rounded-md bg-brand-700 px-4 py-2.5 font-medium text-white hover:bg-brand-800 disabled:opacity-60"
    >
      {children}
    </button>
  );
}
