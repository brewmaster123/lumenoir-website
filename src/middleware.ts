import { defineMiddleware } from 'astro:middleware';

/**
 * Russian typography, applied once while the pages are built: a short word never hangs at the end
 * of a line, a dash never starts one, and numbers stay with the word they belong to.
 */
const nb = '\u00a0';
const tie = (text: string) =>
  text
    .replace(/(^|[\s(«])([А-Яа-яЁё]{1,2}) (?=\S)/g, `$1$2${nb}`)
    .replace(/(^|[\s(«\u00a0])([А-Яа-яЁё]{1,2}) (?=\S)/g, `$1$2${nb}`)
    .replace(/ ([—–])/g, `${nb}$1`)
    .replace(/(\d) (?=[А-Яа-яЁё%])/g, `$1${nb}`)
    .replace(/AI-(?=сервис)/g, 'AI-\u2060')
    .replace(/\b(iOS|watchOS|Apple) (?=\d|Watch)/g, `$1${nb}`);

export const onRequest = defineMiddleware(async (_, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const html = await response.text();
  const out = /<html[^>]* lang="ru"/.test(html)
    ? html.split(/(<(?:script|style|title)\b[\s\S]*?<\/(?:script|style|title)>|<[^>]+>)/g).map((s) => (s.startsWith('<') ? s : tie(s))).join('')
    : html;
  return new Response(out, { status: response.status, headers: response.headers });
});
