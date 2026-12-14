import { requireAdmin } from "@/lib/auth";
import { streamed } from "@/components/admin/streamed";
import { db } from "@/lib/db";
import { formatSum } from "@/lib/money";
import { formatDate } from "@/lib/orders";
import { PageHead } from "@/components/admin/PageHead";

export default streamed(AdminUsers);

async function AdminUsers() {
  await requireAdmin();
  const [users, spent] = await Promise.all([
    db.user.findMany({ where: { passwordHash: { not: "!" } }, orderBy: { createdAt: "desc" }, include: { _count: { select: { orders: true } } } }),
    db.order.groupBy({ by: ["userId"], where: { status: { not: "CANCELLED" } }, _sum: { total: true } }),
  ]);
  const total = (id: string) => spent.find((s) => s.userId === id)?._sum.total ?? 0;
  return (
    <>
      <PageHead title="Mijozlar" sub={`${users.length} ta hisob`} />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-4">Ism</th><th className="p-4">Telefon</th><th className="p-4">Ro'yxatdan</th><th className="p-4 text-right">Buyurtmalar</th><th className="p-4 text-right">Xarid</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 place-items-center rounded-full bg-cobalt-soft font-display text-sm font-semibold text-cobalt">{u.name[0]}</span>
                    <span><span className="block font-medium">{u.name} {u.role === "ADMIN" && <span className="ml-1 rounded bg-saffron px-1 font-mono text-[10px] text-[#12162b]">ADMIN</span>}</span><span className="text-xs text-muted">{u.email}</span></span>
                  </div>
                </td>
                <td className="p-4 font-mono text-xs">{u.phone ?? "—"}</td>
                <td className="p-4 font-mono text-xs text-muted">{formatDate(u.createdAt)}</td>
                <td className="p-4 text-right font-mono tabular">{u._count.orders}</td>
                <td className="p-4 text-right font-mono tabular">{formatSum(total(u.id))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
