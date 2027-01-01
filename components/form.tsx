"use client";

import { ArrowRight, ArrowUpRight, Eye, LoaderCircle, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use, useActionState, useEffect, useId, useRef, useState } from "react";
import { EASE_OUT } from "@/components/motion";
import { readForm } from "@/lib/form-data";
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
// When no answer comes (no connection), the form stays as it was: the error page would take what was typed and
// the idempotency key with it, and the next try could be written twice.
export function Form({ action, children, className = "space-y-4" }: { action: Action; children: ReactNode; className?: string }) {
  const [state, formAction, pending] = useActionState(async (prev: FormState, data: FormData): Promise<FormState> => {
    try {
      return await action(prev, data);
    } catch (e) {
      unstable_rethrow(e); // redirect() and notFound() arrive as errors
      return { error: data.has("idempotencyKey") ? "offline" : "noAnswer", values: readForm(data).values };
    }
  }, {});
  const t = useTranslations();
  const form = useRef<HTMLFormElement>(null);
  // The button was disabled while sending and lost the focus: it goes to the first field to correct.
  useEffect(() => {
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);
  return (
    <form ref={form} action={formAction} noValidate className={className}>
      <FormContext value={{ state, pending }}>
        <AnimatePresence initial={false}>
          {state.error && (
            <motion.p key={`e-${state.error}`} role="alert" {...message} className="rounded-xl bg-down/10 px-4 py-3 text-sm font-medium text-down">
              {t(`errors.${state.error}`)}
            </motion.p>
          )}
          {state.notice && (
            <motion.p key={`n-${state.notice}`} role="status" {...message} className="rounded-xl bg-up/10 px-4 py-3 text-sm font-medium text-up">
              {t(state.notice)}
            </motion.p>
          )}
        </AnimatePresence>
        {children}
      </FormContext>
    </form>
  );
}

const inputClass = "field text-base";
const atEnd = "absolute inset-y-0 right-1 my-auto"; // of a field with pr-12

// Label, control and its error or hint, for the controls below.
function useField(name: string, defaultValue?: string) {
  const { state } = use(FormContext);
  const error = state.fieldErrors?.[name];
  const value = (state.values?.[name] as string | undefined) ?? defaultValue;
  const id = `${useId()}-${name}`;
  return { error, value, id };
}

function Shell({ id, label, error, hint, children, pill = false }: { id: string; label: string; error?: string; hint?: string; children: ReactNode; pill?: boolean }) {
  const t = useTranslations("errors");
  return (
    <div className={`space-y-1.5 ${pill ? "[&>p]:px-4.5" : ""}`}>
      <label htmlFor={id} className={pill ? "sr-only" : "block text-sm font-medium text-soft"}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-down">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-dim">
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

// The eye at the end of a secret field: what was typed shows only while the eye is held down (D-053).
function HoldToSee({ shown, show, className = "" }: { shown: boolean; show: (shown: boolean) => void; className?: string }) {
  const t = useTranslations("common");
  // Letting go counts wherever it happens, and so does another window coming to the front.
  useEffect(() => {
    if (!shown) return;
    const hide = () => show(false);
    const ends = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const name of ends) addEventListener(name, hide);
    return () => {
      for (const name of ends) removeEventListener(name, hide);
    };
  }, [shown, show]);
  return (
    <button
      type="button"
      aria-label={t("holdToSee")}
      title={t("holdToSee")}
      onPointerDown={(e) => e.button === 0 && show(true)}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && show(true)}
      onMouseDown={(e) => e.preventDefault()} // the field keeps the cursor, a phone its keyboard
      onContextMenu={(e) => e.preventDefault()} // what a long press opens on a phone
      className={`grid size-10 shrink-0 touch-none place-items-center rounded-full select-none hover:text-white [-webkit-touch-callout:none] ${shown ? "text-white" : "text-dim"} ${className}`}
    >
      <Eye aria-hidden className="size-[18px]" />
    </button>
  );
}

// The field of the sign-in pages: a pill with its name inside and an icon that still tells what it is
// once it is filled. Children (RoundSubmit) sit at its end.
export function PillField({ name, label, icon: Icon, type = "text", autoComplete, hint, children }: { name: string; label: string; icon: LucideIcon; type?: string; autoComplete?: string; hint?: string; children?: ReactNode }) {
  const { error, value, id } = useField(name);
  const [shown, show] = useState(false);
  return (
    <Shell id={id} label={label} error={error} hint={hint} pill>
      <div className="flex h-12.5 items-center gap-3 rounded-full border border-white/7 bg-[#16141c] pr-1 pl-4.5 transition-[border-color,box-shadow] duration-150 hover:border-white/15 has-[[aria-invalid]]:border-down has-[input:focus]:border-brand-400 has-[input:focus]:shadow-[0_0_0_3px_rgb(109_64_210/0.3)]">
        <Icon aria-hidden className="size-[18px] shrink-0 text-dim" />
        <input
          key={value}
          id={id}
          name={name}
          type={shown ? "text" : type}
          placeholder={label}
          autoComplete={autoComplete}
          autoCapitalize={type === "text" ? undefined : "none"}
          defaultValue={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint autofill:bg-clip-text autofill:[-webkit-text-fill-color:#fff]"
        />
        {type === "password" && <HoldToSee shown={shown} show={show} />}
        {children}
      </div>
    </Shell>
  );
}

// The code of the cabinet (D-052). Not type="password": the browser would offer to remember it and then fill it in for
// whoever sits down at the computer. So it is told not to correct, suggest or learn what is typed either.
export function PinField({ name, label, hint, autoFocus }: { name: string; label: string; hint?: string; autoFocus?: boolean }) {
  const { error, id } = useField(name);
  const [shown, show] = useState(false);
  return (
    <Shell id={id} label={label} error={error} hint={hint}>
      <div className="relative">
        <input
          id={id}
          name={name}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={64}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`${inputClass} pr-12 ${shown ? "" : "[-webkit-text-security:disc]"}`}
        />
        <HoldToSee shown={shown} show={show} className={atEnd} />
      </div>
    </Shell>
  );
}

// The round arrow at the end of a PillField; its name is for screen readers and the tooltip.
export function RoundSubmit({ label }: { label: string }) {
  const { pending } = use(FormContext);
  return (
    <button type="submit" disabled={pending} aria-busy={pending} aria-label={label} title={label} className="btn-violet group size-10 shrink-0 p-0 shadow-[0_0_22px_rgb(109_64_210/0.55)] disabled:cursor-wait">
      {pending ? <LoaderCircle aria-hidden className="size-[18px] animate-spin" /> : <ArrowRight aria-hidden className="size-[18px] transition-transform duration-200 ease-(--ease-out) motion-safe:group-hover:translate-x-0.5" />}
    </button>
  );
}

// One of a few options as tiles. None is chosen beforehand, so the answer is always the user's own.
export function Choice({ name, label, options }: { name: string; label: string; options: { value: string; label: string; icon: LucideIcon }[] }) {
  const { error, value, id } = useField(name);
  const t = useTranslations("errors");
  return (
    <fieldset key={value} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium text-soft">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`press relative flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border bg-inset px-2 py-3 text-sm font-medium text-soft hover:text-white has-checked:border-ahead has-checked:bg-ahead/25 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-300 ${error ? "border-down" : "border-line"}`}
          >
            <input type="radio" name={name} value={o.value} defaultChecked={o.value === value} className="sr-only" />
            <o.icon aria-hidden className="size-5" />
            {o.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-down">
          {t(error)}
        </p>
      )}
    </fieldset>
  );
}

// A single checkbox (consent, flags). Unticked sends nothing, which the schemas read as false.
export function Toggle({ name, label, defaultChecked = false }: { name: string; label: string; defaultChecked?: boolean }) {
  const { state } = use(FormContext);
  const checked = state.values ? state.values[name] === "on" : defaultChecked;
  return (
    <label key={String(checked)} className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-soft">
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
  const [shown, show] = useState(false);
  const secret = type === "password";
  const error = state.fieldErrors?.[name];
  const value = (state.values?.[name] as string | undefined) ?? defaultValue;
  const id = `${useId()}-${name}`; // unique when a page has several forms with the same fields
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-soft">
        {label}
      </label>
      <div className="relative">
        <input
          key={value}
          id={id}
          name={name}
          type={shown ? "text" : type}
          autoComplete={autoComplete}
          autoCapitalize={secret ? "none" : undefined}
          inputMode={inputMode}
          defaultValue={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClass} ${secret ? "pr-12" : ""}`}
        />
        {secret && <HoldToSee shown={shown} show={show} className={atEnd} />}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-down">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-dim">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

// A group of checkboxes sharing one name (lines to return). After a failed submit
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
      <legend className="mb-1 text-sm font-medium text-soft">{legend}</legend>
      <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2.5 rounded-lg py-1.5 text-sm transition-colors hover:text-white">
            <input type="checkbox" name={name} value={o.value} defaultChecked={selected.includes(o.value)} className="checkbox" />
            {o.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-down">
          {t(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-dim">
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
      className={`group disabled:cursor-wait ${compact ? "btn" : "btn-violet w-full py-3"}`}
    >
      {children}
      {pending ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      ) : (
        !compact && <ArrowUpRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) motion-safe:group-hover:rotate-45" />
      )}
    </button>
  );
}
