import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glow } from "~/components/glow";
import { Star } from "~/components/star";
import { Txt } from "~/components/txt";
import { Scroller } from "~/components/ui";
import { color } from "~/lib/theme";

// The screens before the cabinet: the sign, one line and a short form.
export function Gate({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
      <Scroller contentInsetAdjustmentBehavior="never" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24, gap: 30 }}>
        <Glow top={-170} />
        <View style={{ alignItems: "center", gap: 10 }}>
          <Star size={76} />
          <Txt v="title" accessibilityRole="header" style={{ marginTop: 16, textAlign: "center" }}>
            {title}
          </Txt>
          <Txt c={color.dim} style={{ textAlign: "center" }}>
            {lead}
          </Txt>
        </View>
        {children}
      </Scroller>
  );
}
