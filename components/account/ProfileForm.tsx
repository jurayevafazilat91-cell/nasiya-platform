"use client";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateProfile } from "@/app/actions/account";
import { Field } from "../auth/AuthForm";
import type { FormState } from "@/lib/validators";
import { useFormAction } from "../useFormAction";

export function ProfileForm({ name, phone, email }: { name: string; phone: string; email: string }) {
  const [state, submit, pending] = useFormAction<FormState>(updateProfile, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Profil saqlandi");
  }, [state]);
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field name="name" label="Ism" defaultValue={name} errors={state?.fields?.name} autoComplete="name" />
      <Field name="phone" label="Telefon" defaultValue={phone} errors={state?.fields?.phone} placeholder="+998 90 123 45 67" inputMode="tel" autoComplete="tel" />
      <div>
        <p className="label">Email</p>
        <p className="font-mono text-sm text-muted">{email}</p>
      </div>
      {state?.error && <p role="alert" className="text-sm text-anor">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />} Saqlash</button>
    </form>
  );
}
