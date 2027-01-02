// Apart from validation.ts, so that the mobile app does not carry zod for it.
export const formatPhone = (d: string) => `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
