import { router, Stack, useLocalSearchParams } from "expo-router";
import { useTranslations } from "use-intl";
import { CloseButton } from "~/components/close-button";
import { CustomerForm } from "~/components/customer-form";
import { Page } from "~/components/ui";
import { useStore } from "~/lib/use-store";

// A new customer or, with an id, the one being changed.
export default function CustomerFormPage() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const t = useTranslations("customers");
  return (
    <>
      <Stack.Screen options={{ title: id ? t("edit") : t("add"), headerLeft: () => <CloseButton /> }} />
      {id ? (
        <Change id={id} />
      ) : (
        <CustomerForm
          onDone={(customer) => {
            router.back();
            router.push({ pathname: "/customer/[id]", params: { id: customer.id } });
          }}
        />
      )}
    </>
  );
}

function Change({ id }: { id: string }) {
  const asked = useStore("customer", { id });
  // Another customer may have this phone: chosen from the warning, that one is opened.
  return asked.data ? <CustomerForm customer={asked.data} onDone={(c) => (c.id === id ? router.back() : router.replace({ pathname: "/customer/[id]", params: { id: c.id } }))} /> : <Page asked={asked}>{() => null}</Page>;
}
