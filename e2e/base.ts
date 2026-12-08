// BT-80: the app lives under /bets. Tests keep asking for app paths ('/', '/pp', '/api/bets'); these put the prefix
// on, for pages (goto) and for API requests. A path already under /bets, and a full URL, pass through untouched.
import type { APIRequestContext, Page } from '@playwright/test';
import { BASE_PATH, withBase } from '../src/lib/base';

export const under = (url: string): string => (url.startsWith('/') && url !== BASE_PATH && !url.startsWith(`${BASE_PATH}/`) && !url.startsWith(`${BASE_PATH}?`) ? withBase(url) : url);

const DONE = Symbol('bt80');
type Marked = { [DONE]?: true };
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'fetch'] as const;

export function patchRequest<T extends APIRequestContext>(request: T): T {
  if ((request as Marked)[DONE]) return request;
  (request as Marked)[DONE] = true;
  for (const m of METHODS) {
    const call = request[m].bind(request) as (url: unknown, options?: unknown) => unknown;
    (request as unknown as Record<string, unknown>)[m] = (url: unknown, options?: unknown) => call(typeof url === 'string' ? under(url) : url, options);
  }
  return request;
}

export function patchPage(page: Page): Page {
  if ((page as Marked)[DONE]) return page;
  (page as Marked)[DONE] = true;
  const goto = page.goto.bind(page);
  page.goto = (url, options) => goto(under(url), options);
  patchRequest(page.request);
  return page;
}
