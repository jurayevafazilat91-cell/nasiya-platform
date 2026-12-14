"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";

/** Opens the command palette (Ctrl+K). Until it mounts, falls back to the catalog search page. */
export function SearchTrigger() {
  const router = useRouter();
  return (
    <button
      onClick={() => {
        if (!window.dispatchEvent(new CustomEvent("open-search", { cancelable: true }))) return;
        router.push("/catalog");
      }}
      className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm text-muted transition-colors hover:border-ink hover:text-ink md:w-56"
      aria-label="Qidirish"
    >
      <Search className="size-4" />
      <span className="hidden md:inline">Qidirish…</span>
      <kbd className="ml-auto hidden rounded-md border border-line px-1.5 font-mono text-[10px] md:inline">Ctrl K</kbd>
    </button>
  );
}
