import { renderHook } from "@testing-library/react-native";

import { getSyncState } from "./sync-store";
import { getSessionStatus, setSessionStatus, useSync } from "./useSync";
import { emitUnauthorized } from "./unauthorized-channel";
import { startSyncCoordinator } from "./sync-coordinator";

jest.mock("./sync-coordinator", () => ({
  startSyncCoordinator: jest.fn(() => jest.fn()),
  requestSyncNow: jest.fn(),
}));

const mockedStart = startSyncCoordinator as jest.Mock;

const seedOutbox = () => {
  getSyncState().enqueue([
    {
      clientId: "c1",
      feature: "tasks",
      op: "upsert",
      entity: { id: "t1" },
      queuedAt: 1,
    },
  ]);
};

describe("useSync", () => {
  beforeEach(() => {
    mockedStart.mockClear();
    mockedStart.mockImplementation(() => jest.fn());
    getSyncState().reset();
  });

  it("wipes synced data and does not start the coordinator for a guest", () => {
    setSessionStatus("guest");
    seedOutbox();

    renderHook(() => useSync());

    expect(mockedStart).not.toHaveBeenCalled();
    expect(getSyncState().outbox).toEqual([]);
  });

  it("starts the coordinator once when authenticated", () => {
    setSessionStatus("authenticated");

    renderHook(() => useSync());

    expect(mockedStart).toHaveBeenCalledTimes(1);
  });

  it("stops the coordinator on unmount", () => {
    setSessionStatus("authenticated");
    const stop = jest.fn();
    mockedStart.mockImplementation(() => stop);

    const { unmount } = renderHook(() => useSync());
    unmount();

    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("wipes synced data and stops the coordinator when an unauthorized event fires", () => {
    setSessionStatus("authenticated");
    const stop = jest.fn();
    mockedStart.mockImplementation(() => stop);
    seedOutbox();

    renderHook(() => useSync());
    emitUnauthorized();

    expect(getSyncState().outbox).toEqual([]);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("does nothing at mount while the session is still loading", () => {
    setSessionStatus("loading");

    renderHook(() => useSync());

    expect(mockedStart).not.toHaveBeenCalled();
    expect(getSessionStatus()).toBe("loading");
  });
});
