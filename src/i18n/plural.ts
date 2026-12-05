/**
 * Count-aware labels for the coach's numbers (blunders, mistakes, inaccuracies, moves).
 *
 * Arabic does not use one plural for every count: 1 takes the singular, 2 the dual, 3-10 the
 * plural, and 11 and up go back to the singular accusative. Every other locale here takes the
 * singular for 1 and the plural everywhere else, including zero.
 *
 * The three forms live in the locale catalogs, so the words stay translatable; this module only
 * decides which form a count asks for.
 */
export type CountForms = { one: string; two: string; many: string };

export function countNoun(locale: string, count: number, forms: CountForms): string {
  const n = Math.abs(Math.trunc(count));
  if (!locale.toLowerCase().startsWith("ar")) return n === 1 ? forms.one : forms.many;
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n === 0) return forms.many;
  if (n >= 3 && n <= 10) return forms.many;
  return forms.one; // 11 and up: singular accusative
}

export function countLabel(locale: string, count: number, forms: CountForms): string {
  return `${count} ${countNoun(locale, count, forms)}`;
}
