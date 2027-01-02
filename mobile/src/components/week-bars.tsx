import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useEffect } from "react";
import { formatDate, formatNamed } from "@/lib/dates";
import { Sum, Txt } from "~/components/txt";
import { tap } from "~/components/ui";
import { useSession } from "~/lib/session";
import { color, gradient } from "~/lib/theme";

type Day = { day: string; total: bigint };
const HEIGHT = 92;

// Sales of the last days, seven on the start page; a touched day shows its sum, today's stands there at first.
export function WeekBars({ week, label, name }: { week: Day[]; label: string; name?: (day: string) => string }) {
  const { locale } = useSession();
  const [at, setAt] = useState(week.length - 1);
  const most = week.reduce((m, d) => (d.total > m ? d.total : m), 1n);
  const day = week[at];
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 3 }}>
        <Txt v="sub" c={color.dim}>
          {at === week.length - 1 ? label : formatDate(day.day)}
        </Txt>
        <Sum v="title" value={day.total} />
      </View>
      <View style={{ flexDirection: "row", gap: week.length > 7 ? 4 : 8 }}>
        {week.map((d, i) => (
          <Pressable
            key={d.day}
            accessibilityRole="button"
            accessibilityLabel={`${formatDate(d.day)}: ${d.total} UZS`}
            accessibilityState={{ selected: i === at }}
            onPress={() => {
              tap();
              setAt(i);
            }}
            style={{ flex: 1, alignItems: "center", gap: 8 }}
          >
            <View style={{ height: HEIGHT, alignSelf: "stretch", justifyContent: "flex-end", borderRadius: 10, borderCurve: "continuous", backgroundColor: "#ffffff08", overflow: "hidden" }}>
              {d.total > 0n && <Bar part={Number((d.total * 1000n) / most) / 1000} index={i} on={i === at} />}
            </View>
            <Txt v="small" c={i === at ? color.text : color.faint}>
              {name ? name(d.day) : formatNamed(d.day, "short", locale)}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Bar({ part, index, on }: { part: number; index: number; on: boolean }) {
  const grown = useSharedValue(0);
  useEffect(() => {
    grown.set(withDelay(index * 35, withTiming(1, { duration: 420 })));
  }, [grown, index]);
  const height = Math.max(6, part * HEIGHT);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - grown.get()) * height }] }));
  return <Animated.View style={[{ height, borderRadius: 10, borderCurve: "continuous" }, on ? gradient("linear-gradient(180deg, #b09bf0, #6d40d2)") : { backgroundColor: "#472c89" }, style]} />;
}
