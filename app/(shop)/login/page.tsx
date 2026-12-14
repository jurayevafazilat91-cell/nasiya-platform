import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Kirish" };

export default function LoginPage() {
  return (
    <AuthLayout title="Xush kelibsiz" subtitle="Hisobingizga kiring.">
      <Suspense>
        <AuthForm mode="login" />
      </Suspense>
      {process.env.NODE_ENV !== "production" && (
      <p className="mt-8 rounded-2xl bg-surface-2 p-4 text-xs text-muted">
        Demo: <span className="font-mono">demo@bozor.uz / demo12345</span> · admin: <span className="font-mono">admin@bozor.uz / admin12345</span>
      </p>
      )}
    </AuthLayout>
  );
}
