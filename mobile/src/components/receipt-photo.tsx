import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTranslations } from "use-intl";
import { businessDate, formatDate } from "@/lib/dates";
import { formatUzs } from "@/lib/money";
import { PhotoButtons } from "~/components/photo-buttons";
import { Txt } from "~/components/txt";
import { Button, Card, Notice } from "~/components/ui";
import { type Answer, ask } from "~/lib/api";
import { color } from "~/lib/theme";

// The sum of a payment from a photo of its receipt. The seller still checks and submits. `onSum(null)` empties the
// field first: the sum of another receipt, or the suggested one, must not be sent as if this receipt said it.
export function ReceiptPhoto({ onSum }: { onSum: (sum: bigint | null) => void }) {
  const t = useTranslations("receipt");
  const [open, setOpen] = useState(false);
  const read = useMutation({
    mutationFn: async (jpeg: string | null): Promise<Answer<"readReceipt">> => {
      onSum(null);
      const said = jpeg ? await ask("readReceipt", { jpeg }).catch(() => null) : null;
      if (said && "amount" in said && said.amount) onSum(BigInt(said.amount));
      return said ?? { error: "failed" };
    },
  });
  const said = read.data;
  const paid = said && "kind" in said && said.kind === "paid" && said.amount ? said : undefined;
  const other = said && !paid ? ("error" in said ? said.error : said.kind === "paid" ? "failed" : said.kind === "failed" ? "declined" : "other") : undefined;
  const today = businessDate();
  const text = paid && `${t(!paid.date ? "foundNoDate" : paid.date === today ? "found" : "foundOther", { sum: formatUzs(BigInt(paid.amount!)), date: paid.date ? formatDate(paid.date) : "" })} ${t("check")}`;

  if (!open) return <Button kind="quiet" icon="camera" label={t("button")} onPress={() => setOpen(true)} />;
  return (
    <Card>
      <Txt v="strong">{t("button")}</Txt>
      <PhotoButtons busy={read.isPending} onPhoto={(jpeg) => read.mutate(jpeg)} />
      {read.isPending ? (
        <View role="status" style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <ActivityIndicator color={color.brandSoft} />
          <Txt v="sub">{t("reading")}</Txt>
        </View>
      ) : paid && (!paid.date || paid.date === today) ? (
        <Txt v="sub" role="status">
          {text!}
        </Txt>
      ) : paid || other ? (
        <Notice kind="warn">{text ?? t(other!)}</Notice>
      ) : (
        <Txt v="small" c={color.faint}>
          {t("privacy")}
        </Txt>
      )}
    </Card>
  );
}
