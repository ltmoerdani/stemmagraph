/**
 * v407 AC3 tests: backup scheduler boot behaviour.
 * BACKUP_ON_BOOT false/absent: no boot pass (v406 pattern).
 * BACKUP_ON_BOOT=true: exactly one boot pass.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runBackup: vi.fn(),
  log: vi.spyOn(console, 'log').mockImplementation(() => {}),
  errLog: vi.spyOn(console, 'error').mockImplementation(() => {}),
}));

vi.mock('./backupRunner', () => ({ runBackup: mocks.runBackup }));

async function loadScheduler(): Promise<typeof import('./backupScheduler')> {
  return await import('./backupScheduler');
}

beforeEach(() => {
  mocks.runBackup.mockReset();
  mocks.runBackup.mockResolvedValue({ ok: true });
  mocks.log.mockClear();
  mocks.errLog.mockClear();
  delete process.env['BACKUP_ON_BOOT'];
  delete process.env['BACKUP_INTERVAL_HOURS'];
});

afterEach(() => {
  delete process.env['BACKUP_ON_BOOT'];
  delete process.env['BACKUP_INTERVAL_HOURS'];
});

describe('startBackupScheduler boot pass', () => {
  it('default: no boot pass, the scheduler still starts', async () => {
    const { startBackupScheduler } = await loadScheduler();
    const timer = startBackupScheduler();
    timer.unref();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.runBackup).not.toHaveBeenCalled();
    expect(mocks.log).toHaveBeenCalled();
    clearInterval(timer);
  });

  it('BACKUP_ON_BOOT=true: exactly one boot pass', async () => {
    process.env['BACKUP_ON_BOOT'] = 'true';
    const { startBackupScheduler } = await loadScheduler();
    const timer = startBackupScheduler();
    timer.unref();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.runBackup).toHaveBeenCalledTimes(1);
    clearInterval(timer);
  });

  it('BACKUP_ON_BOOT=true and the pass fails: logged, no throw', async () => {
    process.env['BACKUP_ON_BOOT'] = 'true';
    mocks.runBackup.mockRejectedValue(new Error('boom'));
    const { startBackupScheduler } = await loadScheduler();
    const timer = startBackupScheduler();
    timer.unref();
    await new Promise((r) => setTimeout(r, 20));
    expect(mocks.runBackup).toHaveBeenCalledTimes(1);
    expect(mocks.errLog).toHaveBeenCalled();
    clearInterval(timer);
  });
});
