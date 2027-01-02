import { Stack } from "expo-router";
import { CartProvider } from "~/components/cart";
import { color } from "~/lib/theme";

// A sale has pages of its own: the cart, the checkout, the choice of a customer.
export default function Layout() {
  return (
    <CartProvider>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: color.bg },
          headerStyle: { backgroundColor: color.bg },
          headerShadowVisible: false,
          headerTintColor: color.text,
          headerBackButtonDisplayMode: "minimal",
          title: "",
        }}
      />
    </CartProvider>
  );
}
