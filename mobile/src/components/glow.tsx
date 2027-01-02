import { View } from "react-native";
import { gradient } from "~/lib/theme";

// The violet light behind the top of a screen.
export const Glow = ({ top = -260 }: { top?: number }) => (
  <View aria-hidden pointerEvents="none" style={[{ position: "absolute", top, left: -80, right: -80, height: 620 }, gradient("radial-gradient(closest-side, rgba(109, 64, 210, 0.42), rgba(109, 64, 210, 0.12) 55%, rgba(109, 64, 210, 0))")]} />
);
