import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Stagger, StaggerItem } from "@/components/motion";

// What the sign-in pages share: the title, the form and the way to the other page.
export function AuthPage({ title, lead, children, more, question, href, link }: { title: string; lead?: string; children: ReactNode; more?: ReactNode; question?: string; href?: string; link?: string }) {
  return (
    <Stagger className="space-y-5">
      <StaggerItem className="space-y-1 text-center">
        <h1 className="text-[26px] font-semibold">{title}</h1>
        {lead && <p className="text-sm text-balance text-dim">{lead}</p>}
      </StaggerItem>
      <StaggerItem>{children}</StaggerItem>
      {more && <StaggerItem>{more}</StaggerItem>}
      {href && (
        <StaggerItem className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <span className="text-dim">{question}</span>
          <Link href={href} className="group flex items-center gap-1.5 rounded py-1 font-semibold text-brand-200 transition-colors hover:text-white">
            {link}
            <ArrowRight aria-hidden className="size-4 transition-transform duration-200 ease-(--ease-out) motion-safe:group-hover:translate-x-0.5" />
          </Link>
        </StaggerItem>
      )}
    </Stagger>
  );
}
