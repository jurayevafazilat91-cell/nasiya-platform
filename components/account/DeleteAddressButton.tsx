"use client";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteAddress } from "@/app/actions/account";

export function DeleteAddressButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      onClick={() => start(() => deleteAddress(id))}
      disabled={pending}
      className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:text-anor disabled:opacity-40"
      aria-label="Manzilni o'chirish"
    >
      <Trash2 className="size-4" />
    </button>
  );
}
