import { buzz } from "~/components/ui";
import { Refused } from "~/lib/api";
import { sms } from "~/lib/contact";
import { useAsk, useErrorText } from "~/lib/use-store";

const notLinked = (e: unknown) => e instanceof Refused && e.code === "telegramNotLinked";

// A reminder through the store's bot. To a customer who is not connected to it the same text goes by SMS, from the
// seller's own phone.
export function useRemind() {
  const act = useAsk("remind");
  const { error } = useErrorText();
  const send = (id: string, phone: string, text: string) =>
    act.mutate(
      { id },
      {
        onSuccess: () => buzz("Success"),
        onError: (e) => {
          if (notLinked(e)) sms(phone, text);
          else buzz("Error");
        },
      },
    );
  return { send, busy: act.isPending, sent: act.isSuccess, refused: notLinked(act.error) ? null : error(act.error), to: act.variables?.id };
}
