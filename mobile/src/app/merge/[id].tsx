import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { formatPhone } from "@/lib/phone";
import { CloseButton } from "~/components/close-button";
import { Search } from "~/components/search";
import { Txt } from "~/components/txt";
import { buzz, Mark, Notice, Row, Rows, Scroller } from "~/components/ui";
import { ask } from "~/lib/api";
import { sure } from "~/lib/contact";
import { color, gap } from "~/lib/theme";
import { useAct, useErrorText, useSettled, useStore } from "~/lib/use-store";

// Two profiles of one person become one; the seller finds the one that stays and sees it before the merge.
export default function Merge() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("customers");
  const m = useTranslations("mobile");
  const { error } = useErrorText();
  const from = useStore("customer", { id });
  const act = useAct("mergeCustomer");
  const [typed, setTyped] = useState("");
  const q = useSettled(typed.trim());
  const found = useQuery({ queryKey: ["customers", { q }], queryFn: () => ask("customers", { q }), enabled: q.length >= 2, placeholderData: keepPreviousData });
  const people = q.length >= 2 ? found.data?.filter((c) => c.id !== id) : undefined;
  const problem = error(act.error ?? found.error);

  return (
    <>
      <Stack.Screen options={{ title: t("merge"), headerLeft: () => <CloseButton /> }} />
      <Scroller contentContainerStyle={{ padding: gap.screen, gap: 16 }}>
        <Txt v="sub" c={color.dim}>
          {t("mergeLead")}
        </Txt>
        {problem && <Notice>{problem}</Notice>}
        {from.data && (
          <Rows>
            <Row mark={<Mark name={from.data.fullName} />} title={from.data.fullName} lead={formatPhone(from.data.phone)} />
          </Rows>
        )}
        <Txt v="heading">{t("mergeInto")}</Txt>
        <Search label={t("mergeInto")} placeholder={t("mergeSearch")} value={typed} onChange={setTyped} autoFocus />
        {people?.length === 0 && !found.isFetching && (
          <Txt v="sub" role="status" c={color.dim} style={{ textAlign: "center" }}>
            {t("mergeNobody")}
          </Txt>
        )}
        {!!people?.length && (
          <Rows>
            {people.map((c) => (
              <Row
                key={c.id}
                mark={<Mark name={c.fullName} />}
                title={c.fullName}
                lead={formatPhone(c.phone)}
                onPress={() =>
                  !act.isPending &&
                  sure(`${from.data?.fullName} → ${c.fullName}. ${t("mergeLead")}`, t("mergeSubmit"), m("cancel"), () =>
                    act.mutate(
                      { id, intoId: c.id },
                      {
                        onSuccess: () => {
                          buzz("Success");
                          router.back(); // the page below goes on to the profile that stays
                        },
                        onError: () => buzz("Error"),
                      },
                    ),
                  )
                }
              />
            ))}
          </Rows>
        )}
      </Scroller>
    </>
  );
}
