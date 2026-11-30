/**
 * @vitest-environment jsdom
 *
 * CommentsSection component test (GOAL Stemmagraph v416, AC5).
 * Coverage: hide-on-failure when the API is null, list render, optimistic add
 * success/failure, delete button visibility per role, APG delete dialog
 * (initial focus Cancel, success, failure), and Escape closing the dialog.
 * The mock pattern follows MergeApprovalsPanel.test.tsx (v392 AC8c).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import idCommon from '../../lib/i18n/locales/id/common.json';
import { CommentsSection } from './CommentsSection';
import type { CommentItem } from '../../lib/adapters/types';

const mocks = vi.hoisted(() => ({
  listComments: vi.fn(),
  postComment: vi.fn(),
  deleteComment: vi.fn(),
  getCommentApi: vi.fn(),
  authUser: vi.fn(),
}));

function ambilTeks(kamus: unknown, key: string): string {
  let node = kamus as Record<string, unknown> | string | undefined;
  for (const bagian of key.split('.')) {
    if (node === undefined || typeof node === 'string') return key;
    node = node[bagian] as Record<string, unknown> | string | undefined;
  }
  return typeof node === 'string' ? node : key;
}

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      let base = ambilTeks(idCommon, key);
      if (opts && typeof base === 'string') {
        for (const [k, v] of Object.entries(opts)) base = base.replace(`{{${k}}}`, String(v));
      }
      return base;
    },
    i18n: { language: 'id' },
  }),
}));

vi.mock('../../lib/adapters', () => ({
  getCommentApi: mocks.getCommentApi,
}));

vi.mock('../../store/authStore', () => ({
  useAuthStore: (selector: (state: { user: unknown }) => unknown) =>
    selector({ user: mocks.authUser() }),
}));

function buatKomentar(partial: Partial<CommentItem> & { id: string }): CommentItem {
  return {
    memberId: 'member-1',
    userId: 'user-1',
    body: 'Comment body',
    createdAt: '2026-10-27T10:00:00Z',
    ...partial,
  };
}

const KOMENTAR_SAYA = buatKomentar({ id: 'c1', userName: 'John', body: 'Comment by John' });
const KOMENTAR_ORANG = buatKomentar({ id: 'c2', userId: 'user-2', userName: 'Mary', body: 'Comment by Mary' });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCommentApi.mockReturnValue({
    listComments: mocks.listComments,
    postComment: mocks.postComment,
    deleteComment: mocks.deleteComment,
  });
  mocks.authUser.mockReturnValue({
    id: 'user-1',
    role: 'member',
    email: 'john@example.test',
    name: 'John',
    createdAt: '2026-01-01T00:00:00Z',
  });
  mocks.listComments.mockResolvedValue({ comments: [], nextCursor: null });
});

afterEach(cleanup);

async function renderDenganKomentar(...komentar: CommentItem[]) {
  mocks.listComments.mockResolvedValue({ comments: komentar, nextCursor: null });
  render(<CommentsSection memberId="member-1" />);
  await waitFor(() => expect(mocks.listComments).toHaveBeenCalledWith('member-1'));
  if (komentar.length > 0) {
    await screen.findByText(komentar[0].body, { selector: 'p' });
  }
}

describe('CommentsSection (GOAL v416 AC5)', () => {
  it('API null: the section does not render (hide-on-failure)', () => {
    mocks.getCommentApi.mockReturnValue(null);
    const { container } = render(<CommentsSection memberId="member-1" />);
    expect(container.firstChild).toBeNull();
    expect(mocks.listComments).not.toHaveBeenCalled();
  });

  it('initial fetch fails: the section is hidden', async () => {
    mocks.listComments.mockRejectedValue(new Error('boom'));
    const { container } = render(<CommentsSection memberId="member-1" />);
    await waitFor(() => expect(container.firstChild).toBeNull());
  });

  it('comment list renders: names and bodies from listComments', async () => {
    await renderDenganKomentar(KOMENTAR_SAYA, KOMENTAR_ORANG);
    expect(screen.getByText('John')).toBeTruthy();
    expect(screen.getByText('Comment by John')).toBeTruthy();
    expect(screen.getByText('Mary')).toBeTruthy();
    expect(screen.getByText('Comment by Mary')).toBeTruthy();
  });

  it('submit succeeds: the optimistic comment appears before resolve, is replaced by the server data, the draft is empty', async () => {
    let resolvePost!: (v: { comment: CommentItem }) => void;
    mocks.postComment.mockReturnValue(
      new Promise<{ comment: CommentItem }>((res) => {
        resolvePost = res;
      }),
    );

    render(<CommentsSection memberId="member-1" />);
    const textarea = await screen.findByPlaceholderText('Tulis komentar untuk anggota ini');

    fireEvent.change(textarea, { target: { value: 'New optimistic comment' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim' }));

    // Optimistic phase: before postComment resolves, the temporary entry is already visible.
    expect(screen.getByText('New optimistic comment', { selector: 'p' })).toBeTruthy();

    resolvePost({ comment: buatKomentar({ id: 'c-server', body: 'From the server', userName: 'John' }) });

    await waitFor(() => expect(screen.getByText('From the server', { selector: 'p' })).toBeTruthy());
    expect(screen.queryByText('New optimistic comment', { selector: 'p' })).toBeNull();
    expect((textarea as HTMLTextAreaElement).value).toBe('');
    expect(mocks.postComment).toHaveBeenCalledWith('member-1', 'New optimistic comment');
  });

  it('submit fails: the optimistic comment is rolled back, the inline error renders', async () => {
    mocks.postComment.mockRejectedValue(new Error('offline'));

    await renderDenganKomentar(KOMENTAR_SAYA);
    const textarea = screen.getByPlaceholderText('Tulis komentar untuk anggota ini');

    fireEvent.change(textarea, { target: { value: 'Failed send attempt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim' }));

    expect(screen.getByText('Failed send attempt', { selector: 'p' })).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Komentar gagal terkirim. Coba lagi.')).toBeTruthy());
    // The draft is deliberately kept on failure so the user does not lose their text;
    // only the optimistic entry in the list is rolled back.
    expect(screen.queryByText('Failed send attempt', { selector: 'p' })).toBeNull();
    expect(screen.getByText('Comment by John')).toBeTruthy();
  });

  it("delete button: present on own comments, absent on others' (member role)", async () => {
    await renderDenganKomentar(KOMENTAR_SAYA, KOMENTAR_ORANG);
    const tombol = screen.getAllByLabelText('Hapus komentar ini');
    expect(tombol.length).toBe(1);
    // The only button is in the own-comment li (c1).
    expect(tombol[0].closest('li')?.textContent).toContain('Comment by John');
  });

  it('delete button: the owner role sees the button on every comment', async () => {
    mocks.authUser.mockReturnValue({
      id: 'user-9',
      role: 'owner',
      email: 'owner@example.test',
      name: 'Owner',
      createdAt: '2026-01-01T00:00:00Z',
    });
    await renderDenganKomentar(KOMENTAR_SAYA, KOMENTAR_ORANG);
    expect(screen.getAllByLabelText('Hapus komentar ini').length).toBe(2);
  });

  it('delete button: a null user sees no buttons at all', async () => {
    mocks.authUser.mockReturnValue(null);
    await renderDenganKomentar(KOMENTAR_SAYA, KOMENTAR_ORANG);
    expect(screen.queryByLabelText('Hapus komentar ini')).toBeNull();
  });

  it('delete succeeds: alertdialog dialog, initial focus on Cancel, the entry disappears, the success status renders', async () => {
    mocks.deleteComment.mockResolvedValue(undefined);
    await renderDenganKomentar(KOMENTAR_SAYA);

    fireEvent.click(screen.getByLabelText('Hapus komentar ini'));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Batal' }));

    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));

    await waitFor(() => expect(mocks.deleteComment).toHaveBeenCalledWith('c1'));
    await waitFor(() => expect(screen.queryByText('Comment by John')).toBeNull());
    expect(screen.getByText('Komentar telah dihapus.')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('delete fails: deleteComment rejects, the comment stays, the inline error renders', async () => {
    mocks.deleteComment.mockRejectedValue(new Error('forbidden'));
    await renderDenganKomentar(KOMENTAR_SAYA);

    fireEvent.click(screen.getByLabelText('Hapus komentar ini'));
    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }));

    await waitFor(() => expect(screen.getByText('Komentar gagal terkirim. Coba lagi.')).toBeTruthy());
    expect(screen.getByText('Comment by John')).toBeTruthy();
    // Component behavior: a failed delete does not close the dialog so the user can retry.
    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });

  it('Escape in the dialog closes without calling deleteComment', async () => {
    await renderDenganKomentar(KOMENTAR_SAYA);

    fireEvent.click(screen.getByLabelText('Hapus komentar ini'));
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(mocks.deleteComment).not.toHaveBeenCalled();
    expect(screen.getByText('Comment by John')).toBeTruthy();
  });
});
