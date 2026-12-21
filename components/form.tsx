"use client";

import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use, useActionState, useId } from "react";
import { EASE_OUT } from "@/components/motion";
import type { FormState } from "@/lib/validation";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

const message = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, transition: { duration: 0.12 } },
  transition: { duration: 0.25, ease: EASE_OUT },
};

const FormContext = createContext<{ state: FormState; pending: boolean }>({ state: {}, pending: false });

// A form driven by useActionState. The action returns message keys: `error` and field errors from
// the "errors" namespace, `notice` as a full key. Submitted values come back to refill the fields.
export function Form({ action, children, className = "space-y-4" }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const t = useTranslations();
  return (
    <form action={formAction} noValidate className={className}>
      <FormContext value={{ state, pending }}>
        <AnimatePresence initial={false}>
          {state.error && (
            <motion.p key={`e-${state.error}`} role="alert" {...message} className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {t(`errors.${state.error}`)}
            </motion.p>
          )}
          {state.notice && (
            <motion.p key={`n-${state.notice}`} role="status" {...message} className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
              {t(state.notice)}
            </motion.p>
          )}
        </AnimatePresence>
        {children}
      </FormContext>
    </form>
  );
}

const inputClass =
  "block w-full rounded-xl border border-transparent bg-muted px-4 py-3 text-base outline-none transition-[border-color,box-shadow,background-color] duration-150 hover:border-slate-200 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-100 aria-invalid:border-rose-400 aria-invalid:bg-rose-50/50";

// Label, control and its error or hint, for the controls below.
function useField(name: string, defaultValue?: string) {
  const { state } = use(FormContext);
  const error = state.fieldErrors?.[name];
  const value = (state.values?.[name] as string | undefined) ?? defaultValue;
  const id = `${useId()}-${name}`;
  return { error, value, id };
}

function Shell({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: ReactNode }) {
  const t = useTranslations("errors");
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-rose-600">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function Select({ name, label, options, defaultValue, hint }: { name: string; label: string; options: { value: string; label: string }[]; defaultValue?: string; hint?: string }) {
  const { error, value, id } = useField(name, defaultValue);
  return (
    <Shell id={id} label={label} error={error} hint={hint}>
      <select key={value} id={id} name={name} defaultValue={value} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function TextArea({ name, label, defaultValue, hint, rows = 3 }: { name: string; label: string; defaultValue?: string; hint?: string; rows?: number }) {
  const { error, value, id } = useField(name, defaultValue);
  return (
    <Shell id={id} label={label} error={error} hint={hint}>
      <textarea key={value} id={id} name={name} rows={rows} defaultValue={value} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} className={inputClass} />
    </Shell>
  );
}

// A single checkbox (consent, flags). Unticked sends nothing, which the schemas read as false.
export function Toggle({ name, label, defaultChecked = false }: { name: string; label: string; defaultChecked?: boolean }) {
  const { state } = use(FormContext);
  const checked = state.values ? state.values[name] === "on" : defaultChecked;
  return (
    <label key={String(checked)} className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-700">
      <input type="checkbox" name={name} defaultChecked={checked} className="checkbox" />
      {label}
    </label>
  );
}

export function Field({
  name,
  label,
  type = "text",
  autoComplete,
  hint,
  defaultValue,
  inputMode,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  defaultValue?: string;
  inputMode?: "numeric" | "tel" | "search";
}) {
  const { state } = use(FormContext);
  const t = useTranslations("errors");
  const error = state.fieldErrors?.[name];
  const value = (state.values?.[name] as string | undefined) ?? defaultValue;
  const id = `${useId()}-${name}`; // unique when a page has several forms with the same fields
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
        {label}
      </label>
      <input
        key={value}
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={inputClass}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-rose-600">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-slate-500">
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
      <legend className="mb-1 text-sm font-semibold text-slate-700">{legend}</legend>
      <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 text-sm transition-colors hover:text-ink-950">
            <input type="checkbox" name={name} value={o.value} defaultChecked={selected.includes(o.value)} className="checkbox" />
            {o.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-semibold text-rose-600">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-slate-500">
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
      className={`group pressable inline-flex items-center justify-center gap-2 rounded-xl text-sm font-bold disabled:cursor-wait disabled:opacity-60 ${
        compact
          ? "border border-slate-200 bg-white px-4 py-2 text-ink-950 hover:border-slate-300 hover:bg-muted"
          : "w-full bg-ink-950 px-5 py-3.5 text-white hover:bg-ink-800"
      }`}
    >
      {children}
      {pending ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      ) : (
        !compact && <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) group-hover:rotate-45" />
      )}
    </button>
  );
}
