import DateTimePicker from "@expo/ui/community/datetime-picker";
import { useState } from "react";
import { formatDate, isIsoDate } from "@/lib/dates";
import { Field } from "~/components/field";
import { Txt } from "~/components/txt";
import { Row } from "~/components/ui";
import { color } from "~/lib/theme";

// Noon, so that no time zone of a phone moves the day.
const toDate = (day: string) => new Date(`${day}T12:00:00`);
const toDay = (at: Date) => [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

// A day in the phone's own calendar. Used in Rows.
export function DateField({ label, value, max, onChange }: { label: string; value: string; max: string; onChange: (day: string) => void }) {
  const [open, setOpen] = useState(false);
  const os = process.env.EXPO_OS;
  // The browser preview has no calendar.
  if (os === "web") return <Field label={label} defaultValue={value} onChangeText={(text) => isIsoDate(text) && text <= max && onChange(text)} />;
  const picker = (
    <DateTimePicker
      mode="date"
      presentation="dialog"
      value={toDate(value)}
      maximumDate={toDate(max)}
      accentColor={color.brandSoft}
      onValueChange={(_event, at) => {
        setOpen(false);
        onChange(toDay(at));
      }}
      onDismiss={() => setOpen(false)}
    />
  );
  if (os === "ios") return <Row title={label} last={picker} />;
  return (
    <>
      <Row title={label} value={<Txt v="strong" c={color.brandPale}>{formatDate(value)}</Txt>} onPress={() => setOpen(true)} />
      {open && picker}
    </>
  );
}
