/**
 * @vitest-environment jsdom
 *
 * P0/P2 fixes: the relationship-privacy settings surface through the adapter,
 * not raw fetch. This test pins four contracts:
 * 1. getPrivacySettingsApi is null for adapters without the method (mock/supabase).
 * 2. Capability detection: custom adapters that are not RestAdapter still get
 *    exposed through setAdapter().
 * 3. REST: GET/PUT to /trees/:id/privacy-settings with a bearer token;
 *    422 { errors } surfaces as AdapterError.serverErrors.
 * 4. Token persistence: localStorage is restored in the constructor, cleared on
 *    logout and on 401 after a failed refresh (including anti-recursion).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getPrivacySettingsApi, getAdapter, resetAdapter, setAdapter } from './index';
import { RestAdapter } from './rest.adapter';
import { MockAdapter } from './mock.adapter';
import { AdapterError } from './types';
import type { DataAdapter } from './types';

const TOKEN_KEY = 'stemmagraph.auth-token';
const SETTINGS = { relationshipSteps: 2, relationshipMode: 'redact-full', posthumousYears: 30 };

const json = (status: number, payload: unknown) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const makeRest = (onTokenRefresh?: () => Promise<string | null>) =>
  new RestAdapter(onTokenRefresh ? { baseUrl: 'http://stub.test', onTokenRefresh } : { baseUrl: 'http://stub.test' });

beforeEach(() => {
  localStorage.clear();
  resetAdapter();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetAdapter();
  localStorage.clear();
});

describe('getPrivacySettingsApi (factory)', () => {
  it('null for MockAdapter without a settings backend', () => {
    setAdapter(new MockAdapter());
    expect(getPrivacySettingsApi()).toBeNull();
  });

  it('exposes a custom adapter that is not RestAdapter (capability detection)', () => {
    const custom = {
      getPrivacySettings: vi.fn(),
      updatePrivacySettings: vi.fn(),
    } as unknown as DataAdapter;
    setAdapter(custom);
    expect(getPrivacySettingsApi()).toBe(custom);
  });

  it('null when one capability method is missing', () => {
    const partial = { getPrivacySettings: vi.fn() } as unknown as DataAdapter;
    setAdapter(partial);
    expect(getPrivacySettingsApi()).toBeNull();
  });

  it('exposes the real RestAdapter', () => {
    const rest = makeRest();
    setAdapter(rest);
    expect(getPrivacySettingsApi()).toBe(rest);
  });
});

describe('RestAdapter privacy settings routing', () => {
  it('GET carries the bearer token to /trees/:id/privacy-settings', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-live');
    const fetchMock = vi.fn().mockResolvedValue(json(200, SETTINGS));
    vi.stubGlobal('fetch', fetchMock);

    const settings = await makeRest().getPrivacySettings('t1');

    expect(settings).toEqual(SETTINGS);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://stub.test/trees/t1/privacy-settings');
    expect(init.method).toBe('GET');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-live');
  });

  it('PUT 422 { errors } surfaces as an AdapterError with serverErrors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json(422, { code: 'INVALID_PRIVACY_SETTINGS', errors: ['relationshipPrivacy.error.stepsOutOfRange'] }));
    vi.stubGlobal('fetch', fetchMock);

    const err = await makeRest()
      .updatePrivacySettings('t1', { relationshipSteps: 99, relationshipMode: 'redact-full', posthumousYears: 30 })
      .catch((e) => e);

    expect(err).toBeInstanceOf(AdapterError);
    expect((err as AdapterError).statusCode).toBe(422);
    expect((err as AdapterError).serverErrors).toEqual(['relationshipPrivacy.error.stepsOutOfRange']);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('PUT');
    expect(init.body).toBe(
      JSON.stringify({ relationshipSteps: 99, relationshipMode: 'redact-full', posthumousYears: 30 }),
    );
  });
});

describe('RestAdapter token persistence', () => {
  it('login stores the token in localStorage and the constructor restores it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        json(200, {
          user: { id: 'u1', email: 'a@b.c', name: 'A', createdAt: '2026-01-01T00:00:00Z' },
          token: 'tok-1',
        }),
      )
      .mockResolvedValueOnce(json(200, SETTINGS));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().login({ email: 'a@b.c', password: 'x' });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-1');

    // A new instance (simulated reload) must use the persisted token.
    const restored = makeRest();
    expect(restored.getAuthToken()).toBe('tok-1');
    await restored.getPrivacySettings('t1');
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-1');
  });

  it('logout clears the token from localStorage even when the server errors', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-1');
    const fetchMock = vi.fn().mockResolvedValue(json(500, { code: 'SERVER_ERROR', message: 'boom' }));
    vi.stubGlobal('fetch', fetchMock);

    await makeRest().logout().catch(() => undefined);

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('a 401 with a successful retry stores the new token from the refresh', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-old');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { code: 'AUTH_REQUIRED' }))
      .mockResolvedValueOnce(json(200, SETTINGS));
    vi.stubGlobal('fetch', fetchMock);

    const settings = await makeRest(async () => 'tok-new').getPrivacySettings('t1');

    expect(settings).toEqual(SETTINGS);
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-new');
    const [, retryInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect((retryInit.headers as Record<string, string>).Authorization).toBe('Bearer tok-new');
  });

  it('a 401 with no new token clears the old token', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-stale');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401, { code: 'AUTH_REQUIRED' })));

    const err = await makeRest(async () => null).getPrivacySettings('t1').catch((e) => e);

    expect(err).toBeInstanceOf(AdapterError);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('a refresh that calls getSession does not loop when the session is also 401', async () => {
    localStorage.setItem(TOKEN_KEY, 'tok-stale');
    const fetchMock = vi.fn().mockResolvedValue(json(401, { code: 'AUTH_REQUIRED' }));
    vi.stubGlobal('fetch', fetchMock);

    let rest: RestAdapter | null = null;
    rest = makeRest(async () => {
      const session = await rest!.getSession();
      return session ? rest!.getAuthToken() : null;
    });

    await expect(rest.getPrivacySettings('t1')).rejects.toBeInstanceOf(AdapterError);
    expect(fetchMock.mock.calls.length).toBe(2);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('factory onTokenRefresh wiring', () => {
  it('getAdapter() in rest mode retries the request after the session is validated', async () => {
    vi.stubEnv('VITE_DATA_ADAPTER', 'rest');
    vi.stubEnv('VITE_API_BASE_URL', 'http://stub.test');
    localStorage.setItem(TOKEN_KEY, 'tok-live');
    resetAdapter();

    let treeCalls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/auth/session')) {
        return json(200, { user: { id: 'u1', email: 'a@b.c', name: 'A', createdAt: '2026-01-01T00:00:00Z' } });
      }
      if (url.endsWith('/trees/t1/privacy-settings')) {
        treeCalls += 1;
        return treeCalls === 1 ? json(401, { code: 'AUTH_REQUIRED' }) : json(200, SETTINGS);
      }
      return json(404, { code: 'NOT_FOUND', message: 'unexpected' });
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(getAdapter()).toBeInstanceOf(RestAdapter);
    const api = getPrivacySettingsApi();
    expect(api).not.toBeNull();
    const settings = await api!.getPrivacySettings('t1');

    expect(settings).toEqual(SETTINGS);
    expect(treeCalls).toBe(2);
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok-live');
  });
});
