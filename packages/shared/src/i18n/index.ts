import { en, type Strings } from './en';

export type Locale = 'en';
const dictionaries: Record<Locale, Strings> = { en };

export function strings(locale: Locale = 'en'): Strings {
  return dictionaries[locale];
}
export type { Strings };
