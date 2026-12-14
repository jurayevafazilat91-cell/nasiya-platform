import { requireAdmin } from "@/lib/auth";
import { streamed } from "@/components/admin/streamed";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { PageHead } from "@/components/admin/PageHead";
import { CouponForm, CouponActions } from "@/components/admin/Coupons";

export default streamed(AdminCoupons);

async function AdminCoupons() {
  await requireAdmin();
  const coupons = await db.coupon.findMany({ orderBy: { createdAt: "desc" } });
  return (
    <>
      <PageHead title="Promokodlar" sub="Savat va checkoutda qo'llanadi" />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-4">Kod</th><th className="p-4">Chegirma</th><th className="p-4">Shart</th><th className="p-4">Ishlatilgan</th><th className="p-4">Muddat</th><th className="p-4" /></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {coupons.map((c) => (
                <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                  <td className="p-4 font-mono font-semibold">{c.code}</td>
                  <td className="p-4">{c.type === "PERCENT" ? `${c.value}%` : formatSum(c.value)}</td>
                  <td className="p-4 text-muted">{c.minSubtotal ? `${formatSum(c.minSubtotal)}dan` : "—"}</td>
                  <td className="p-4 font-mono tabular">{c.used}{c.usageLimit !== null && ` / ${c.usageLimit}`}</td>
                  <td className="p-4 font-mono text-xs text-muted">{c.expiresAt ? c.expiresAt.toISOString().slice(0, 10) : "—"}</td>
                  <td className="p-4"><CouponActions id={c.id} active={c.active} code={c.code} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CouponForm />
      </div>
    </>
  );
}
