"use client";
import { useTransition } from "react";
import { Loader2, LogOut } from "lucide-react";
import { logout } from "@/app/actions/auth";

/** Full page load after sign-out so no signed-in page survives in the client router cache. */
export function LogoutButton() {
  const [pending, start] = useTransition();
  return (
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a hard load is the point: it drops the client router cache
    <button className="btn-outline" disabled={pending} onClick={() => start(async () => { await logout(); window.location.assign("/"); })}>
      {pending ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} Chiqish
    </button>
  );
}
