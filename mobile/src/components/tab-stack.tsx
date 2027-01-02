import { Stack } from "expo-router";
import { color } from "~/lib/theme";

const ios = process.env.EXPO_OS === "ios";

// A tab with the phone's large title, which shrinks into the bar as the page is scrolled.
export const TabStack = ({ title }: { title?: string }) => (
  <Stack
    screenOptions={{
      title,
      headerShown: title !== undefined,
      headerLargeTitleEnabled: true,
      headerLargeTitleShadowVisible: false,
      headerShadowVisible: false,
      headerTransparent: ios,
      headerLargeStyle: { backgroundColor: "transparent" },
      headerStyle: ios ? undefined : { backgroundColor: color.bg },
      headerTitleStyle: ios ? undefined : { fontSize: 24, fontWeight: "700" },
      headerTintColor: color.text,
      contentStyle: { backgroundColor: color.bg },
    }}
  />
);
