import { businessDate } from "@/lib/dates";
import { dateRange } from "@/lib/validation";
import { requirePermission } from "@/server/auth/session";
import { EXPORTS, type ExportKind, exportCsv } from "@/server/services/reports";

// CSV download (PRD J-5): owner-only, recorded in the audit log by exportCsv.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const actor = await requirePermission(slug, "export.data");
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  if (!EXPORTS.includes(kind as ExportKind)) return new Response("Bad request", { status: 400 });
  const { from, to } = dateRange({ from: url.searchParams.get("from") ?? undefined, to: url.searchParams.get("to") ?? undefined }, businessDate());
  const { filename, csv } = await exportCsv(actor, kind as ExportKind, from, to);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
