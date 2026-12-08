import { describe, expect, it } from 'vitest';
import { BASE_PATH, stripBase, withBase } from '../src/lib/base';
import nextConfig from '../next.config';

describe('BT-80: the app lives under /bets', () => {
  it('next.config serves the app under the base path, and / goes there', async () => {
    expect(nextConfig.basePath).toBe('/bets');
    expect(BASE_PATH).toBe('/bets');
    const redirects = await nextConfig.redirects!();
    expect(redirects).toContainEqual({ source: '/', destination: '/bets', basePath: false, permanent: false });
  });

  it('withBase puts the prefix on, without a slash before a query', () => {
    expect(withBase('/')).toBe('/bets');
    expect(withBase('/?tab=settle')).toBe('/bets?tab=settle');
    expect(withBase('/api/bets')).toBe('/bets/api/bets');
    expect(withBase('/pp/abc?edit=1')).toBe('/bets/pp/abc?edit=1');
  });

  it('stripBase takes it off again', () => {
    expect(stripBase('/bets')).toBe('/');
    expect(stripBase('/bets/analytics')).toBe('/analytics');
    expect(stripBase('/betsy')).toBe('/betsy');
    for (const p of ['/', '/pp', '/pp/abc']) expect(stripBase(withBase(p))).toBe(p);
  });
});
