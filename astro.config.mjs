// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The only two values that change when the site moves to another server or domain.
// Override them without touching code: SITE_URL=https://example.com BASE_PATH=/ npm run build
const site = process.env.SITE_URL ?? 'https://brewmaster123.github.io';
const base = process.env.BASE_PATH ?? '/lumenoir-website/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.endsWith('/404/') })],
  // English lives at the root. A new language gets its own folder: /ru/, /zh/ …
  i18n: { defaultLocale: 'en', locales: ['en'], routing: { prefixDefaultLocale: false } },
  build: { inlineStylesheets: 'always' },
});
