import { getTranslations } from "next-intl/server";
import { Field, Form, Submit } from "@/components/form";
import { requirePermission } from "@/server/auth/session";
import { listBranches } from "@/server/services/branches";
import { createBranchAction, renameBranchAction, setBranchActiveAction } from "../actions";

export default async function BranchesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const actor = await requirePermission(slug, "store.settings");
  const [list, t, common] = await Promise.all([listBranches(actor), getTranslations("branches"), getTranslations("common")]);
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-stone-600">{t("lead")}</p>
      </div>

      <div className="max-w-md rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="mb-4 font-medium">{t("add")}</h2>
        <Form action={createBranchAction.bind(null, slug)}>
          <Field name="branchName" label={t("name")} autoComplete="off" />
          <Submit>{t("create")}</Submit>
        </Form>
      </div>

      {list.length === 0 ? (
        <p className="text-stone-600">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
          {list.map((branch) => (
            <li key={branch.id} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
              <Form action={renameBranchAction.bind(null, slug, branch.id)} className="space-y-2">
                <Field name="branchName" label={t("name")} defaultValue={branch.name} autoComplete="off" />
                <Submit compact>{common("save")}</Submit>
              </Form>
              <Form action={setBranchActiveAction.bind(null, slug, branch.id, !branch.isActive)} className="space-y-2 sm:text-right">
                <p className={branch.isActive ? "text-sm text-green-800" : "text-sm text-stone-500"}>
                  {branch.isActive ? common("active") : common("inactive")}
                </p>
                <Submit compact>{branch.isActive ? common("deactivate") : common("activate")}</Submit>
              </Form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
