"use client";

import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use, useActionState, useId } from "react";
import type { FormState } from "@/lib/validation";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const FormContext = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });

// A form driven by useActionState. The action returns message keys: `error` and field errors from
// the "errors" namespace, `notice` as a full key. Submitted values come back to refill the fields.
export function Form({ action, children, className = "space-y-4" }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const t = useTranslations();
  return (
    <form action={formAction} noValidate className={className}>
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
  defaultValue,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  defaultValue?: string;
}) {
  const { state } = use(FormContext);
  const t = useTranslations("errors");
  const error = state.fieldErrors?.[name];
  const value = (state.values?.[name] as string | undefined) ?? defaultValue;
  const id = `${useId()}-${name}`; // unique when a page has several forms with the same fields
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

// A group of checkboxes sharing one name (roles, branches, permissions). After a failed submit
// the ticked boxes come back from the action's values; otherwise `defaults` apply.
export function Checkboxes({
  name,
  legend,
  options,
  defaults = [],
  hint,
}: {
  name: string;
  legend: string;
  options: { value: string; label: string }[];
  defaults?: readonly string[];
  hint?: string;
}) {
  const { state } = use(FormContext);
  const t = useTranslations("errors");
  const error = state.fieldErrors?.[name];
  const selected = state.values ? [state.values[name] ?? []].flat() : defaults;
  const id = `${useId()}-${name}`;
  return (
    <fieldset key={selected.join()} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} className="space-y-2">
      <legend className="text-sm font-medium text-stone-700">{legend}</legend>
      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 py-1 text-sm">
            <input
              type="checkbox"
              name={name}
              value={o.value}
              defaultChecked={selected.includes(o.value)}
              className="size-4 accent-brand-700"
            />
            {o.label}
          </label>
        ))}
      </div>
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
    </fieldset>
  );
}

export function Submit({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  const { pending } = use(FormContext);
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`rounded-md font-medium disabled:opacity-60 ${
        compact
          ? "border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-800 hover:bg-stone-50"
          : "w-full bg-brand-700 px-4 py-2.5 text-white hover:bg-brand-800"
      }`}
    >
      {children}
    </button>
  );
}
