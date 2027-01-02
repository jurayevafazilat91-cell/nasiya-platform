import { router, Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { useCart } from "~/components/cart";
import { CustomerForm } from "~/components/customer-form";

// A customer who was not in the list goes straight into the sale.
export default function NewCustomer() {
  const t = useTranslations("customers");
  const cart = useCart();
  return (
    <>
      <Stack.Screen options={{ title: t("add") }} />
      <CustomerForm
        onDone={(customer) => {
          cart.change({ customer });
          router.dismissTo("/sell/checkout");
        }}
      />
    </>
  );
}
