"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { login, register } from "@/app/actions/auth";
import type { FormState } from "@/lib/validators";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : register, undefined);
  const next = useSearchParams().get("next") ?? "";
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (state?.redirect) window.location.assign(state.redirect);
  }, [state]);
  const q = next ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <AnimatePresence>
        {state?.error && (
          <motion.p role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-anor/10 px-4 py-3 text-sm text-anor">
            {state.error}
          </motion.p>
        )}
      </AnimatePresence>
      {mode === "register" && <Field key={`n${state?.values?.name}`} name="name" label="Ism" autoComplete="name" defaultValue={state?.values?.name} errors={state?.fields?.name} />}
      <Field key={`e${state?.values?.email}`} name="email" label="Email" type="email" autoComplete="email" defaultValue={state?.values?.email} errors={state?.fields?.email} />
      <Field
        name="password"
        label="Parol"
        type={show ? "text" : "password"}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        errors={state?.fields?.password}
        hint={mode === "register" ? "Kamida 8 ta belgi" : undefined}
        suffix={
          <button type="button" onClick={() => setShow(!show)} className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink" aria-label={show ? "Parolni yashirish" : "Parolni ko'rsatish"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        }
      />
      <button className="btn-primary h-12 w-full" disabled={pending || !!state?.redirect}>
        {(pending || state?.redirect) && <Loader2 className="size-4 animate-spin" />}
        {mode === "login" ? "Kirish" : "Hisob yaratish"}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>Hisobingiz yo'qmi? <Link href={`/register${q}`} className="font-medium text-cobalt hover:underline">Ro'yxatdan o'ting</Link></>
        ) : (
          <>Hisobingiz bormi? <Link href={`/login${q}`} className="font-medium text-cobalt hover:underline">Kiring</Link></>
        )}
      </p>
    </form>
  );
}

export function Field({ name, label, errors, hint, suffix, ...props }: React.InputHTMLAttributes<HTMLInputElement> & {
  name: string; label: string; errors?: string[]; hint?: string; suffix?: React.ReactNode;
}) {
  const id = `f-${name}`;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input id={id} name={name} className={suffix ? "input pr-12" : "input"} aria-invalid={!!errors} aria-describedby={errors ? `${id}-err` : hint ? `${id}-hint` : undefined} {...props} />
        {suffix}
      </div>
      {errors ? (
        <p id={`${id}-err`} className="mt-1.5 text-sm text-anor">{errors[0]}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
