// The same as in components/data.tsx of the site.
export const AGREEMENT_TONE = { pending: "amber", active: "blue", overdue: "pink", completed: "green", disputed: "amber", cancelled: "gray" } as const;
export const SALE_TONE = { completed: "green", partially_returned: "amber", returned: "gray", cancelled: "gray" } as const;
export const ITEM_TONE = { paid: "green", partially_paid: "blue", overdue: "pink", due: "amber", upcoming: "gray" } as const;
