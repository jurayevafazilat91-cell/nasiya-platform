"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function SavedToast({ message }: { message: string }) {
  const router = useRouter();
  useEffect(() => {
    toast.success(message);
    router.replace(window.location.pathname, { scroll: false });
  }, [message, router]);
  return null;
}
