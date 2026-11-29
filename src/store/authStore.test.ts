/**
 * @vitest-environment jsdom
 *
 * P1 fix: isAuthenticated dipersist sementara token bisa hilang. Test ini
 * memaku perilaku initialize() saat sesi tidak bisa dipulihkan:
 * - adapter menjawab null (sesi PASTI tidak valid) => user dan flag dibuang;
 * - adapter melempar error transport => identitas cache dipertahankan;
 * - sesi valid => user dari server menang.
 * initialize() juga tidak boleh berulang setelah isInitialized true.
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
  it('sesi null menghapus user dan isAuthenticated yang dipersist', async () => {
    mocks.getSession.mockResolvedValue(null);

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isInitialized).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it('error transport mempertahankan identitas cache', async () => {
    mocks.getSession.mockRejectedValue(new Error('Failed to fetch'));

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toEqual(cachedUser);
    expect(state.isAuthenticated).toBe(true);
    expect(state.isInitialized).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it('sesi valid memakai user dari server', async () => {
    mocks.getSession.mockResolvedValue({ user: freshUser });

    await useAuthStore.getState().initialize();

    const state = useAuthStore.getState();
    expect(state.user).toEqual(freshUser);
    expect(state.isAuthenticated).toBe(true);
  });

  it('tidak memanggil adapter lagi setelah isInitialized true', async () => {
    mocks.getSession.mockResolvedValue(null);
    await useAuthStore.getState().initialize();
    mocks.getSession.mockClear();

    await useAuthStore.getState().initialize();

    expect(mocks.getSession).not.toHaveBeenCalled();
  });
});
