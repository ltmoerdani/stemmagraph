/**
 * @vitest-environment jsdom
 *
 * Wiring test v402 AC5: ExportControls gains an Export JSON action.
 * The button triggers a GET /api/v1/trees/:id/export/json fetch with
 * credentials include, mode follows the existing privacy state (clean
 * default, full only after the confirmation checkbox), a 200 response
 * is downloaded as a blob with the filename from the Content-Disposition header,
 * non-200 shows an error message without crashing, and the button is disabled
 * while an export runs. The mock pattern follows ImportControls.csv-wiring.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import { ExportControls } from './ExportControls';

const mocks = vi.hoisted(() => ({
  currentFamilyTreeId: 'tree-1' as string | null,
  fetchMock: vi.fn(),
  createObjectURL: vi.fn((_blob: Blob) => 'blob:mock-url'),
  revokeObjectURL: vi.fn(),
  anchorClick: vi.fn(),
  adapter: {
    getTree: vi.fn(async () => ({ id: 'tree-1', name: 'Big Family' })),
  },
}));

vi.mock('lucide-react', () => ({
  Download: () => null,
  FileArchive: () => null,
  FileImage: () => null,
  FileJson: () => null,
  FileText: () => null,
  Presentation: () => null,
  Printer: () => null,
  ChevronDown: () => null,
}));

vi.mock('html2canvas', () => ({
  default: vi.fn(async () => ({
    toDataURL: () => 'data:image/png;base64,aaa',
    width: 10,
    height: 10,
  })),
}));

vi.mock('jspdf', () => ({
  default: class {
    addImage() {}
    save() {}
  },
}));

vi.mock('../../../lib/poster/renderer', () => ({
  renderPosterPdf: vi.fn(async () => ({ pdfBytes: new Uint8Array(), warnings: [] })),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts === undefined ? key : `${key}:${JSON.stringify(opts)}`,
  }),
}));

vi.mock('../../../store/familyStore', () => ({
  useFamilyStore: (
    selector: (s: {
      currentFamilyTreeId: string | null;
      records: unknown[];
      relationships: unknown[];
      members: unknown[];
    }) => unknown,
  ) =>
    selector({
      currentFamilyTreeId: mocks.currentFamilyTreeId,
      records: [],
      relationships: [],
      members: [],
    }),
}));

vi.mock('../../../lib/adapters', () => ({
  getAdapter: () => mocks.adapter,
}));

/**
 * Minimal Response stub: only the parts read by exportAsJson
 * (ok, status, headers.get, blob). Deterministic without undici.
 */
function stubResponse(
  status: number,
  headers: Record<string, string> = {}
) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    blob: async () =>
      new Blob(['{"schemaVersion":"stemmagraph-tree-export/1"}'], {
        type: 'application/json',
      }),
  };
}

function openExportMenu() {
  fireEvent.click(screen.getByLabelText('Export family tree'));
}

/** Selects the full privacy mode then confirms the archive checkbox. */
function unlockFullArchive(container: HTMLElement) {
  const fullRadio = container.querySelector<HTMLInputElement>(
    'input[name="export-privacy-mode"][value="full"]'
  );
  expect(fullRadio).toBeTruthy();
  fireEvent.click(fullRadio!);
  const confirm = container.querySelector<HTMLInputElement>(
    'input[type="checkbox"]'
  );
  expect(confirm).toBeTruthy();
  fireEvent.click(confirm!);
}

describe('ExportControls JSON wiring (v402)', () => {
  beforeEach(() => {
    mocks.currentFamilyTreeId = 'tree-1';
    mocks.fetchMock.mockReset();
    mocks.adapter.getTree.mockClear();
    mocks.createObjectURL.mockClear();
    mocks.revokeObjectURL.mockClear();
    vi.stubGlobal('fetch', mocks.fetchMock);
    Object.defineProperty(URL, 'createObjectURL', {
      value: mocks.createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: mocks.revokeObjectURL,
      configurable: true,
      writable: true,
    });
    mocks.anchorClick.mockClear();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      mocks.anchorClick
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    cleanup();
  });

  it('shows the Export JSON button and downloads via blob using the header filename', async () => {
    mocks.fetchMock.mockResolvedValueOnce(
      stubResponse(200, {
        'content-disposition': 'attachment; filename="tree-20261026.json"',
      })
    );
    const { container } = render(<ExportControls />);
    openExportMenu();

    const button = screen.getByTestId('export-json-button');
    expect(button).toBeTruthy();
    expect(button.textContent).toContain('export.jsonButton');
    fireEvent.click(button);

    await waitFor(() => {
      expect(mocks.fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url, init] = mocks.fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/v1/trees/tree-1/export/json');
    expect(init.credentials).toBe('include');

    await waitFor(() => {
      expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    });
    const blob = mocks.createObjectURL.mock.calls[0][0];
    expect(blob.type).toContain('application/json');
    // The filename is taken from the Content-Disposition header, not the fallback.
    const anchor = mocks.anchorClick.mock
      .instances[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('tree-20261026.json');
    expect(mocks.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    // Success closes the dropdown; the error line does not render.
    expect(screen.queryByTestId('export-json-button')).toBeNull();
    expect(container.querySelector('[data-testid="export-json-error"]')).toBeNull();
  });

  it('sends mode=full only after the full archive checkbox is confirmed', async () => {
    mocks.fetchMock.mockResolvedValueOnce(stubResponse(200));
    const { container } = render(<ExportControls />);
    openExportMenu();

    // Before confirmation: the mode stays clean even if the full radio is selected.
    unlockFullArchive(container);
    fireEvent.click(screen.getByTestId('export-json-button'));

    await waitFor(() => {
      expect(mocks.fetchMock).toHaveBeenCalledTimes(1);
    });
    const [url] = mocks.fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v1/trees/tree-1/export/json?mode=full');
  });

  it('shows the error message on 401 without crashing', async () => {
    mocks.fetchMock.mockResolvedValueOnce(stubResponse(401));
    render(<ExportControls />);
    openExportMenu();

    fireEvent.click(screen.getByTestId('export-json-button'));

    await waitFor(() => {
      expect(screen.getByTestId('export-json-error')).toBeTruthy();
    });
    expect(screen.getByTestId('export-json-error').textContent).toContain(
      'export.jsonError'
    );
    expect(mocks.createObjectURL).not.toHaveBeenCalled();
    // The dropdown stays open so the message is visible.
    expect(screen.getByTestId('export-json-button')).toBeTruthy();
  });

  it('disables the button while the export request is in flight', async () => {
    let resolveFetch!: (value: ReturnType<typeof stubResponse>) => void;
    mocks.fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );
    render(<ExportControls />);
    openExportMenu();

    const button = screen.getByTestId(
      'export-json-button'
    ) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);

    await waitFor(() => {
      expect(
        (screen.getByTestId('export-json-button') as HTMLButtonElement)
          .disabled
      ).toBe(true);
    });

    resolveFetch(stubResponse(200));
    await waitFor(() => {
      expect(mocks.createObjectURL).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('export-json-button')).toBeNull();
  });
});
