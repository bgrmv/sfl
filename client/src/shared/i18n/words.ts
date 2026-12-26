import { language, type Language } from './language';

/** The forms a language needs beside a number (CLDR); `other` is also the form of a fraction. */
interface Forms {
  en: { one: string; other: string };
  lv: { zero: string; one: string; other: string };
  ru: { one: string; few: string; many: string; other: string };
}

const RULES: Partial<Record<Language, Intl.PluralRules>> = {};

/** The form of a word for a number: `plural('ru', 5, { one: 'матч', few: 'матча', … })` is «матчей». */
export function plural<L extends Language>(
  of: L,
  count: number,
  forms: Forms[L],
): string {
  const rules = (RULES[of] ??= new Intl.PluralRules(of));
  return (
    (forms as Record<string, string>)[rules.select(count)] ??
    (forms as Forms['en']).other
  );
}

/** A number as the language writes it: "2.5" is «2,5» in Russian and Latvian. */
export const numberText = (
  value: number,
  options?: Intl.NumberFormatOptions,
): string => new Intl.NumberFormat(language(), options).format(value);

/** 0.7 is "70%", «70 %» in Russian. */
export const percentText = (share: number): string =>
  numberText(share, { style: 'percent' });

const ORDER: Partial<Record<Language, Intl.Collator>> = {};

/** The order of names in the alphabet of the page; "9" stands before "10". */
export function byName(a: string, b: string): number {
  const now = language();
  return (ORDER[now] ??= new Intl.Collator(now, { numeric: true })).compare(
    a,
    b,
  );
}
