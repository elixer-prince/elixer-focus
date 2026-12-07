import * as SecureStore from "expo-secure-store";

import { getAccessToken } from "./axios-client";
import { signOut } from "./auth";
import { getSyncState } from "./sync-store";
import { getRefreshToken } from "./token-refresh";
import { tasksStore } from "../shared-stores";

const secureStore = (SecureStore as unknown as { __store: Map<string, string> })
  .__store;

describe("signOut", () => {
  beforeEach(() => {
    secureStore.clear();
    getSyncState().reset();
  });

  it("clears tokens and wipes synced local data", async () => {
    await SecureStore.setItemAsync("access_token", "a1");
    await SecureStore.setItemAsync("refresh_token", "r1");
    getSyncState().enqueue([
      {
        clientId: "c1",
        feature: "tasks",
        op: "upsert",
        entity: { id: "t1" },
        queuedAt: 1,
      },
    ]);
    tasksStore.setState({
      tasks: [
        {
          id: "t1",
          title: "x",
          category: "work",
          isCompleted: false,
          isSelected: false,
          createdAt: 1,
          updatedAt: 1,
        },
      ] as never,
      taskHistory: [],
    });

    await signOut();

    await expect(getAccessToken()).resolves.toBeNull();
    await expect(getRefreshToken()).resolves.toBeNull();
    expect(getSyncState().outbox).toEqual([]);
    expect(getSyncState().lastSyncVersion).toBe(0);
    expect(tasksStore.getState().tasks).toEqual([]);
  });
});
