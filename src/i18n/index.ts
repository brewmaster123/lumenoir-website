import { en } from './en';
import { ru } from './ru';

/** To add a language: write `xx.ts` with the same shape, list it here and in astro.config.mjs, add pages in src/pages/xx/. */
export type Dictionary = typeof en;
export const dictionaries = { en, ru };
export type Locale = keyof typeof dictionaries;
export type PageName = 'home' | 'privacy' | 'support' | 'none';

/** Each language is named in itself, so that its own readers recognise it. */
export const languages: { code: Locale; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'ru', name: 'Русский' },
];

export const paths: Record<PageName, string> = { home: '', privacy: 'privacy/', support: 'support/', none: '' };

export const t = (locale: Locale): Dictionary => dictionaries[locale];

const root = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** Builds an internal link that survives any base path and any locale prefix. */
export function link(locale: Locale, path = ''): string {
  const prefix = locale === 'en' ? '' : `${locale}/`;
  return `${root}${prefix}${path}`;
}

export const asset = (path: string): string => `${root}${path}`;
