// Manual grouping: Intl's uz-UZ output differs across Node/browser ICU builds and breaks hydration.
export function formatNumber(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatSum(n: number): string {
  return `${formatNumber(n)} so'm`;
}

export function discountPercent(price: number, oldPrice: number | null | undefined): number {
  if (!oldPrice || oldPrice <= price) return 0;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}
