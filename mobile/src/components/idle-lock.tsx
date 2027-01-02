import { type ReactNode, useEffect, useRef } from "react";
import { AppState, View } from "react-native";
import { ask } from "~/lib/api";
import { lock } from "~/lib/session";

// Closes the cabinet when nobody has touched it for 15 minutes, as the site does (components/idle-lock.tsx, D-052),
// also while the app lay in the background. The site stops answering by itself; this clears the screen too.

const IDLE = 15 * 60_000;
const TELL = 2 * 60_000;

export function IdleLock({ children }: { children: ReactNode }) {
  const touched = useRef(0);
  const told = useRef(0);

  useEffect(() => {
    touched.current = told.current = Date.now();
    const check = () => {
      if (Date.now() - touched.current >= IDLE) lock();
    };
    const timer = setInterval(check, 10_000);
    const state = AppState.addEventListener("change", (now) => now === "active" && check());
    return () => {
      clearInterval(timer);
      state.remove();
    };
  }, []);

  const touch = () => {
    const now = Date.now();
    if (now - touched.current >= IDLE) return lock();
    touched.current = now;
    // Typing for long asks the site for nothing, so it is told that the seller is here.
    if (now - told.current < TELL) return;
    told.current = now;
    ask("session", {}).catch(() => {});
  };

  return (
    <View style={{ flex: 1 }} onTouchStart={touch} onTouchMove={touch}>
      {children}
    </View>
  );
}
