import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen, Stack } from "expo-router";
import { DarkTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import { type ReactNode, useEffect } from "react";
import { AppState, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { IntlProvider } from "use-intl";
import { BUSINESS_TZ } from "@/lib/dates";
import ru from "@/messages/ru.json";
import uz from "@/messages/uz.json";
import { IdleLock } from "~/components/idle-lock";
import { Waiting } from "~/components/ui";
import { Refused } from "~/lib/api";
import { installPluralRules } from "~/lib/plural-rules";
import { queries, start, useSession } from "~/lib/session";
import { color } from "~/lib/theme";

installPluralRules();
SplashScreen.preventAutoHideAsync();

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: color.brandSoft, background: color.bg, card: color.bg, text: color.text, border: color.line } };
const offline = new Refused("offline");

export default function RootLayout() {
  const { phase, locale } = useSession();
  useEffect(() => {
    start();
    if (process.env.EXPO_OS === "web") return; // a browser tells by itself
    // Back in the app, the sums on the screen are asked again: meanwhile somebody may have sold or paid on the site.
    const state = AppState.addEventListener("change", (now) => focusManager.setFocused(now === "active"));
    return () => state.remove();
  }, []);
  useEffect(() => {
    if (phase !== "starting") SplashScreen.hide();
  }, [phase]);
  if (phase === "starting") return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg }}>
      <StatusBar style="light" />
      <QueryClientProvider client={queries}>
        <IntlProvider locale={locale} messages={locale === "ru" ? (ru as typeof uz) : uz} timeZone={BUSINESS_TZ}>
          <ThemeProvider value={theme}>
            {phase === "offline" ? (
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Waiting asked={{ data: undefined, error: offline, refetch: start }} />
              </View>
            ) : (
              <Guard on={phase === "open"}>
                <Screens />
              </Guard>
            )}
          </ThemeProvider>
        </IntlProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const Guard = ({ on, children }: { on: boolean; children: ReactNode }) => (on ? <IdleLock>{children}</IdleLock> : <View style={{ flex: 1 }}>{children}</View>);

function Screens() {
  const { phase, store } = useSession();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: color.bg },
        headerStyle: { backgroundColor: color.bg },
        headerShadowVisible: false,
        headerTintColor: color.text,
        headerBackButtonDisplayMode: "minimal",
        title: "",
      }}
    >
      <Stack.Protected guard={phase === "open" && !!store}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="customer/[id]" />
        <Stack.Screen name="agreement/[id]" />
        <Stack.Screen name="payment/[id]" />
        <Stack.Screen name="sale/[id]" />
        <Stack.Screen name="product/[id]" />
        <Stack.Screen name="payments" />
        <Stack.Screen name="reports" />
        <Stack.Screen name="calendar" />
        <Stack.Screen name="duplicates" />
        <Stack.Screen name="store-settings" />
        <Stack.Screen name="bot" />
        <Stack.Screen name="assistant" options={{ presentation: "modal" }} />
        <Stack.Screen name="goods" options={{ presentation: "modal" }} />
        <Stack.Screen name="product-form" options={{ presentation: "modal" }} />
        <Stack.Screen name="variant-form" options={{ presentation: "modal" }} />
        <Stack.Screen name="refund/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="merge/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="change-pin" options={{ presentation: "modal" }} />
        <Stack.Screen name="change-password" options={{ presentation: "modal" }} />
        <Stack.Screen name="sell" options={{ presentation: "fullScreenModal", headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="customer-form" options={{ presentation: "modal" }} />
        <Stack.Screen name="pay/[id]" options={{ presentation: "modal" }} />
      </Stack.Protected>
      {/* Also the first page of a seller who has no store yet. */}
      <Stack.Protected guard={phase === "open"}>
        <Stack.Screen name="new-store" options={store ? { presentation: "modal" } : { headerShown: false, animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === "signedOut"}>
        <Stack.Screen name="sign-in" options={{ headerShown: false, animation: "fade" }} />
        <Stack.Screen name="sign-up" options={{ headerShown: false }} />
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={phase === "locked" || phase === "noPin"}>
        <Stack.Screen name="lock" options={{ headerShown: false, animation: "fade" }} />
      </Stack.Protected>
    </Stack>
  );
}
