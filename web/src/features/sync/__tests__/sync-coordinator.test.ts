import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const mockAxiosPost = vi.hoisted(() => vi.fn());
vi.mock("@/config/axios", () => ({
  default: { post: mockAxiosPost },
}));

const mockPostMessage = vi.fn();
class MockBroadcastChannel {
  postMessage = mockPostMessage;
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();
}
Object.defineProperty(globalThis, "BroadcastChannel", {
  value: MockBroadcastChannel,
  writable: true,
  configurable: true,
});

const mockLockRequest = vi.fn();
Object.defineProperty(navigator, "locks", {
  value: { request: mockLockRequest },
  writable: true,
  configurable: true,
});

import { useSyncStore } from "@/features/sync/stores/sync-store";
import {
  startSyncCoordinator,
  requestSyncNow,
} from "@/features/sync/services/sync-coordinator";

let stopCoordinator: (() => void) | undefined;
let postSyncResolve: (value: unknown) => void;
let postSyncPromise: Promise<unknown>;

beforeEach(() => {
  localStorage.clear();
  useSyncStore.getState().reset();
  vi.clearAllMocks();
  mockLockRequest.mockImplementation((_name: string, callback: () => void) => {
    callback();
    return Promise.resolve();
  });
  postSyncPromise = new Promise((resolve) => {
    postSyncResolve = resolve;
  });
  mockAxiosPost.mockResolvedValue(postSyncPromise as never);
});

afterEach(() => {
  if (stopCoordinator) {
    stopCoordinator();
    stopCoordinator = undefined;
  }
  vi.useRealTimers();
});

describe("sync coordinator clock offset", () => {
  it("uses response receipt time as sentAt, not the request midpoint", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T00:00:00.000Z"));

    useSyncStore.setState({ lastSyncVersion: 5 });

    stopCoordinator = startSyncCoordinator();
    requestSyncNow();
    // Fire the due immediate flush timer without advancing the fake clock,
    // so runSync reads sentAt while Date.now() is still the start time.
    vi.runOnlyPendingTimers();
    expect(mockAxiosPost).toHaveBeenCalledTimes(1);

    // runSync is now suspended waiting on postSync. Move the clock forward
    // 100 ms, then resolve the response with a serverTime 5000 ms after the
    // start time.
    vi.advanceTimersByTime(100);
    postSyncResolve({
      data: {
        success: true,
        data: {
          serverVersion: 6,
          serverTime: "2026-12-06T00:00:05.000Z",
          conflicts: [],
        },
      },
    });

    // Flush the microtask chain: postSync resolves sendOnce, which resolves
    // postSync, which resumes runSync and applies the result.
    for (let i = 0; i < 8; i += 1) {
      await Promise.resolve();
    }

    const store = useSyncStore.getState();
    // Fix: offset = serverTime - responseReceiptTime = 5000 - 100 = 4900.
    // Buggy midpoint: offset = 5000 - 50 = 4950.
    expect(store.clockOffsetMs).toBe(4900);
  });
});
