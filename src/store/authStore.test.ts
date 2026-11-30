/**
 * @vitest-environment jsdom
 *
 * P1 fix: isAuthenticated is persisted while the token can be gone. This test
 * pins initialize() behavior when the session cannot be restored:
 * - adapter answers null (session DEFINITELY invalid) => user and flag discarded;
 * - adapter throws a transport error => cached identity is kept;
 * - valid session => server user wins.
 * initialize() also must not repeat after isInitialized is true.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore } from './authStore';

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('@/lib/adapters', () => ({
  getAdapter: () => ({ getSession: mocks.getSession }),
  AuthError: class AuthError extends Error {},
}));

const cachedUser = {
  id: 'u-cache',
  email: 'cache@b.c',
  name: 'Cached',
  createdAt: '2026-01-01T00:00:00Z',
};

const freshUser = {
  id: 'u-fresh',
  email: 'fresh@b.c',
  name: 'Fresh',
  createdAt: '2026-02-01T00:00:00Z',
};

beforeEach(() => {
  mocks.getSession.mockReset();
  localStorage.clear();
  useAuthStore.setState({
    user: cachedUser,
    isAuthenticated: true,
    isLoading: false,
    error: null,
    isInitialized: false,
  });
});

describe('authStore.initialize (P1 session restore)', () => {
  it('a null session clears the persisted user and isAuthenticated', async () => {
    mocks.getSession.mockResolvedValue(null);

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isInitialized).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it('a transport error keeps the cached identity', async () => {
    mocks.getSession.mockRejectedValue(new Error('Failed to fetch'));

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toEqual(cachedUser);
    expect(state.isAuthenticated).toBe(true);
    expect(state.isInitialized).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it('a valid session uses the user from the server', async () => {
    mocks.getSession.mockResolvedValue({ user: freshUser });

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toEqual(freshUser);
    expect(state.isAuthenticated).toBe(true);
  });

  it('does not call the adapter again after isInitialized is true', async () => {
    mocks.getSession.mockResolvedValue(null);
    await useAuthStore.getState().initialize();
    mocks.getSession.mockClear();

    await useAuthStore.getState().initialize();

    expect(mocks.getSession).not.toHaveBeenCalled();
  });
});
