import { getSyncState } from "./sync-store";
import { postSync, SyncApiError } from "./sync-api";
import { attemptTokenRefresh } from "./token-refresh";
import { requestSyncNow, startSyncCoordinator } from "./sync-coordinator";

jest.mock("./sync-api", () => {
  const actual = jest.requireActual("./sync-api");
  return { ...actual, postSync: jest.fn() };
});

jest.mock("./token-refresh", () => ({
  attemptTokenRefresh: jest.fn(),
}));

const mockedPostSync = postSync as jest.Mock;
const mockedRefresh = attemptTokenRefresh as jest.Mock;

const flushMicrotasks = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

const okResponse = (version: number) => ({
  serverVersion: version,
  serverTime: new Date().toISOString(),
  conflicts: [],
});

describe("sync-coordinator", () => {
  let stop: (() => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    getSyncState().reset();
    mockedPostSync.mockReset();
    mockedRefresh.mockReset();
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    jest.useRealTimers();
  });

  it("runs a migration when there is no prior sync version", async () => {
    mockedPostSync.mockResolvedValue(okResponse(1));

    stop = startSyncCoordinator();
    await flushMicrotasks();

    expect(mockedPostSync).toHaveBeenCalledWith(
      expect.objectContaining({ lastSyncVersion: 0 }),
    );
    expect(getSyncState().lastSyncVersion).toBe(1);
  });

  it("schedules a flush after the debounce when a prior version exists", async () => {
    getSyncState().applySyncResult({
      version: 5,
      serverTime: new Date().toISOString(),
      sentAt: Date.now(),
      features: [],
    });
    mockedPostSync.mockResolvedValue(okResponse(6));

    stop = startSyncCoordinator();
    expect(mockedPostSync).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(2000);

    expect(mockedPostSync).toHaveBeenCalledTimes(1);
    expect(getSyncState().lastSyncVersion).toBe(6);
  });

  it("refreshes the token and retries after an unauthorized response", async () => {
    getSyncState().applySyncResult({
      version: 5,
      serverTime: new Date().toISOString(),
      sentAt: Date.now(),
      features: [],
    });
    mockedPostSync
      .mockRejectedValueOnce(new SyncApiError("unauthorized", "expired"))
      .mockResolvedValueOnce(okResponse(6));
    mockedRefresh.mockResolvedValue(true);

    stop = startSyncCoordinator();
    await jest.advanceTimersByTimeAsync(2000);
    await flushMicrotasks();

    expect(mockedRefresh).toHaveBeenCalled();
    expect(mockedPostSync).toHaveBeenCalledTimes(2);
    expect(getSyncState().lastError).toBeNull();
    expect(getSyncState().lastSyncVersion).toBe(6);
  });

  it("requestSyncNow triggers an immediate flush", async () => {
    getSyncState().applySyncResult({
      version: 5,
      serverTime: new Date().toISOString(),
      sentAt: Date.now(),
      features: [],
    });
    mockedPostSync.mockResolvedValue(okResponse(6));

    stop = startSyncCoordinator();
    requestSyncNow();
    await jest.advanceTimersByTimeAsync(0);

    expect(mockedPostSync).toHaveBeenCalledTimes(1);
  });
});
