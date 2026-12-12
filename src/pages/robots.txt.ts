import type { APIRoute } from 'astro';
import { asset } from '../i18n';
// Crawlers read robots.txt only at the root of a domain, so on github.io/lumenoir-website/ it is informative;
// it starts to count as soon as the site has a domain of its own.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(asset('sitemap-index.xml'), site)}\n`);
