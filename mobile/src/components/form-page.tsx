import { type ReactNode, useRef } from "react";
import type { ScrollViewInstance } from "react-native";
import { Button, buzz, Notice, Scroller } from "~/components/ui";
import { gap } from "~/lib/theme";
import { useErrorText } from "~/lib/use-store";

// A page with one form: what is wrong stands above the fields, the button below them.
export function FormPage({ act, submit, label, disabled, children }: { act: { error: unknown; isPending: boolean }; submit: () => Promise<unknown>; label: string; disabled?: boolean; children: ReactNode }) {
  const { formError } = useErrorText();
  const page = useRef<ScrollViewInstance>(null);
  const problem = formError(act.error);
  return (
    <Scroller ref={page} contentContainerStyle={{ padding: gap.screen, paddingBottom: 48, gap: 16 }}>
      {problem && <Notice>{problem}</Notice>}
      {children}
      <Button
        label={label}
        busy={act.isPending}
        disabled={disabled}
        onPress={() =>
          submit().then(
            () => buzz("Success"),
            () => {
              buzz("Error");
              page.current?.scrollTo({ y: 0 });
            },
          )
        }
      />
    </Scroller>
  );
}
