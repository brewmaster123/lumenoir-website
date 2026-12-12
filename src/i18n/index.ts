import { en } from './en';

/** To add a language: write `xx.ts` with the same shape, list it here and in astro.config.mjs, add pages in src/pages/xx/. */
export const dictionaries = { en } as const;
export type Locale = keyof typeof dictionaries;
export type Dictionary = typeof en;

export const t = (locale: Locale): Dictionary => dictionaries[locale];

const root = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/** Builds an internal link that survives any base path and any locale prefix. */
export function link(locale: Locale, path = ''): string {
  const prefix = locale === 'en' ? '' : `${locale}/`;
  return `${root}${prefix}${path}`;
}

export const asset = (path: string): string => `${root}${path}`;
