import { useState } from "react";
import { useErrorText } from "~/lib/use-store";

// What is typed into a form; `failure` is the site's last refusal, which names the fields that are wrong.
export function useForm<F extends Record<string, string>>(first: F, failure: unknown) {
  const { fieldError } = useErrorText();
  const [form, setForm] = useState(first);
  const set = (name: keyof F, value: string) => setForm((f) => ({ ...f, [name]: value }));
  const error = (name: keyof F) => fieldError(failure, name as string);
  return {
    form,
    setForm,
    bind: (name: keyof F) => ({ value: form[name], onChangeText: (value: string) => set(name, value), error: error(name) }),
    bindSum: (name: keyof F) => ({ value: form[name], onChange: (digits: string) => set(name, digits), error: error(name) }),
  };
}
