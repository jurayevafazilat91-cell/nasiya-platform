import { useMutation } from "@tanstack/react-query";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { Button, Notice } from "~/components/ui";
import { print, sharePdf } from "~/lib/paper";

// A document on paper, or as a file to send. `name` is the file's name.
export function PaperButtons({ html, name }: { html: () => string; name: string }) {
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const toPaper = useMutation({ mutationFn: () => print(html()) });
  const toFile = useMutation({ mutationFn: () => sharePdf(html(), name) });
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button kind="quiet" icon="print" label={c("print")} busy={toPaper.isPending} onPress={() => toPaper.mutate()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button kind="quiet" icon="doc" label={m("pdf")} busy={toFile.isPending} onPress={() => toFile.mutate()} />
        </View>
      </View>
      {(toPaper.isError || toFile.isError) && <Notice>{m("notPrinted")}</Notice>}
    </View>
  );
}
