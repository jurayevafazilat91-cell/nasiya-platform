// The phone's engine (Hermes) may have no Intl.PluralRules, and the texts need it: "1 день, 2 дня, 5 дней". These are
// the rules for the app's two languages, for whole numbers, which is all the texts count.
export function plural(locale: string, n: number): "one" | "few" | "many" | "other" {
  if (!locale.startsWith("ru")) return n === 1 ? "one" : "other";
  const tens = Math.abs(n) % 100;
  const ones = tens % 10;
  if (ones === 1 && tens !== 11) return "one";
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? "few" : "many";
}

export function installPluralRules() {
  if (typeof Intl.PluralRules === "function") return;
  class Rules {
    constructor(readonly locale: string | string[] = "uz") {}
    select(n: number) {
      return plural([this.locale].flat()[0], n);
    }
  }
  Object.assign(Intl, { PluralRules: Rules });
}
