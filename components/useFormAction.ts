"use client";
import { startTransition, useActionState } from "react";

/**
 * useActionState for forms that must keep the user's input when the server returns errors.
 * React resets an uncontrolled <form action={...}> after every submit, valid or not;
 * submitting through onSubmit avoids that reset. Use as <form onSubmit={submit}>.
 */
export function useFormAction<S>(action: (state: Awaited<S>, data: FormData) => S | Promise<S>, initial: Awaited<S>) {
  const [state, dispatch, pending] = useActionState<S, FormData>(action, initial);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => dispatch(data));
  };
  return [state, submit, pending] as const;
}
