import type { APIRoute } from 'astro';
import { asset } from '../i18n';
export const GET: APIRoute = () =>
  new Response(JSON.stringify({
    name: 'Lumenoir', short_name: 'Lumenoir', start_url: asset(''), display: 'browser',
    background_color: '#010412', theme_color: '#010412',
    icons: [192, 512].map((s) => ({ src: asset(`icon-${s}.png`), sizes: `${s}x${s}`, type: 'image/png' })),
  }), { headers: { 'Content-Type': 'application/manifest+json' } });
