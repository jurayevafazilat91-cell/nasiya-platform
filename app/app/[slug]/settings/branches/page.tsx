import { getTranslations } from "next-intl/server";
import { Field, Form, Submit } from "@/components/form";
import { Stagger, StaggerItem } from "@/components/motion";
import { HeroButton, PageHero } from "@/components/page-hero";
import { Badge, Card, CardHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth/session";
import { listBranches } from "@/server/services/branches";
import { createBranchAction, renameBranchAction, setBranchActiveAction } from "../actions";

export default async function BranchesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const actor = await requirePermission(slug, "store.settings");
  const [list, t, common] = await Promise.all([listBranches(actor), getTranslations("branches"), getTranslations("common")]);
  return (
    <>
      <PageHero title={t("title")} lead={t("lead")} actions={<HeroButton href="#add">{t("add")}</HeroButton>} />
      <Stagger className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <StaggerItem>
          <Card>
            <CardHeader title={t("list")} subtitle={t("listLead")} />
            {list.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">{t("empty")}</p>
            ) : (
              <Stagger as="ul" className="space-y-3" step={0.05}>
                {list.map((branch) => (
                  <StaggerItem
                    as="li"
                    key={branch.id}
                    className="grid gap-4 rounded-2xl bg-muted p-4 transition-shadow duration-300 hover:shadow-card sm:grid-cols-[1fr_auto] sm:items-end"
                  >
                    <Form action={renameBranchAction.bind(null, slug, branch.id)} className="flex flex-wrap items-end gap-3">
                      <div className="min-w-48 flex-1">
                        <Field name="branchName" label={t("name")} defaultValue={branch.name} autoComplete="off" />
                      </div>
                      <Submit compact>{common("save")}</Submit>
                    </Form>
                    <Form action={setBranchActiveAction.bind(null, slug, branch.id, !branch.isActive)} className="flex items-center gap-3 sm:justify-end">
                      <Badge tone={branch.isActive ? "green" : "gray"} dot>
                        {branch.isActive ? common("active") : common("inactive")}
                      </Badge>
                      <Submit compact>{branch.isActive ? common("deactivate") : common("activate")}</Submit>
                    </Form>
                  </StaggerItem>
                ))}
              </Stagger>
            )}
          </Card>
        </StaggerItem>
        <StaggerItem id="add" className="scroll-mt-4">
          <Card>
            <CardHeader title={t("add")} />
            <Form action={createBranchAction.bind(null, slug)}>
              <Field name="branchName" label={t("name")} autoComplete="off" />
              <Submit>{t("create")}</Submit>
            </Form>
          </Card>
        </StaggerItem>
      </Stagger>
    </>
  );
}
