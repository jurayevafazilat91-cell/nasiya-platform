import Link from "next/link";
import { User } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";

export async function AccountButton() {
  const user = await getCurrentUser();
  if (!user)
    return (
      <Link href="/login" className="icon-btn" aria-label="Kirish">
        <User className="size-5" />
      </Link>
    );
  return (
    <Link
      href={user.role === "ADMIN" ? "/admin" : "/account"}
      className="ml-1 grid size-9 place-items-center rounded-full bg-cobalt font-display text-sm font-semibold text-on-cobalt transition-transform hover:scale-105"
      aria-label={`Kabinet: ${user.name}`}
      title={user.name}
    >
      {user.name[0]?.toUpperCase()}
    </Link>
  );
}
