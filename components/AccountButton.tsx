import Link from "next/link";
import { User } from "lucide-react";

export async function AccountButton() {
  return (
    <Link href="/account" className="icon-btn" aria-label="Kabinet">
      <User className="size-5" />
    </Link>
  );
}
