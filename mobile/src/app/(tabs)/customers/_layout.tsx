import { useTranslations } from "use-intl";
import { TabStack } from "~/components/tab-stack";

export default function Layout() {
  return <TabStack title={useTranslations("customers")("title")} />;
}
