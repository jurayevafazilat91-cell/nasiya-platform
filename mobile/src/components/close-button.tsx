import { router } from "expo-router";
import { Pressable } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";

// Of a page that came up from below.
export function CloseButton() {
  const t = useTranslations("overview");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("payClose")} hitSlop={10} onPress={() => router.back()} style={{ padding: 8 }}>
      <Icon name="close" size={18} />
    </Pressable>
  );
}
