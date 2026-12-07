import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import { persist, type PersistStorage } from "zustand/middleware";

export type SyncFeatureStatus = "pending" | "synced" | "error";

export type SyncErrorSubtype =
  | "network"
  | "unauthorized"
  | "rate_limited"
  | "server_error"
  | "validation_error";

export type SyncOutboxItem = {
  clientId: string;
  feature: string;
  op: "upsert" | "delete";
  entity: Record<string, unknown>;
  idempotencyKey?: string;
  queuedAt: number;
};

export type SyncError = {
  subtype: SyncErrorSubtype;
  message: string;
  at: number;
};

export const SKEW_WARNING_THRESHOLD_MS = 30_000;

export type SyncStore = {
  outbox: SyncOutboxItem[];
  lastSyncVersion: number;
  status: SyncFeatureStatus;
  featureStatus: Record<string, SyncFeatureStatus>;
  lastError: SyncError | null;
  lastSyncedAt: number | null;
  clockOffsetMs: number;
  isSyncing: boolean;
  enqueue: (items: SyncOutboxItem[]) => void;
  removeByClientIds: (clientIds: string[]) => void;
  setSyncing: (isSyncing: boolean) => void;
  applySyncResult: (params: {
    version: number;
    serverTime: string;
    sentAt: number;
    features: string[];
  }) => void;
  setError: (error: SyncError) => void;
  reset: () => void;
};

type PersistedSyncState = {
  outbox: SyncOutboxItem[];
  lastSyncVersion: number;
  status: SyncFeatureStatus;
  featureStatus: Record<string, SyncFeatureStatus>;
  lastError: SyncError | null;
  lastSyncedAt: number | null;
  clockOffsetMs: number;
};

const initialState = {
  outbox: [] as SyncOutboxItem[],
  lastSyncVersion: 0,
  status: "pending" as SyncFeatureStatus,
  featureStatus: {} as Record<string, SyncFeatureStatus>,
  lastError: null as SyncError | null,
  lastSyncedAt: null as number | null,
  clockOffsetMs: 0,
  isSyncing: false,
};

const asyncStorageStorage: PersistStorage<PersistedSyncState> = {
  getItem: async (name: string) => {
    const value = await AsyncStorage.getItem(name);
    return value ? JSON.parse(value) : null;
  },
  setItem: async (name: string, value: unknown) => {
    await AsyncStorage.setItem(name, JSON.stringify(value));
  },
  removeItem: async (name: string) => {
    await AsyncStorage.removeItem(name);
  },
};

export const useSyncStore = create<SyncStore>()(
  persist(
    immer((set) => ({
      ...initialState,
      enqueue: (items) =>
        set((state) => {
          state.outbox.push(...items);
          state.status = "pending";
          items.forEach((item) => {
            state.featureStatus[item.feature] = "pending";
          });
        }),
      removeByClientIds: (clientIds) =>
        set((state) => {
          const removing = new Set(clientIds);
          state.outbox = state.outbox.filter(
            (item) => !removing.has(item.clientId),
          );
        }),
      setSyncing: (isSyncing) =>
        set((state) => {
          state.isSyncing = isSyncing;
        }),
      applySyncResult: ({ version, serverTime, sentAt, features }) => {
        const offset = Date.parse(serverTime) - sentAt;
        if (Math.abs(offset) > SKEW_WARNING_THRESHOLD_MS) {
          console.warn(
            `Clock skew of ${Math.round(offset / 1000)}s detected; adjusting sync timestamps.`,
          );
        }
        set((state) => {
          state.lastSyncVersion = version;
          state.lastSyncedAt = Date.parse(serverTime);
          state.clockOffsetMs = offset;
          state.lastError = null;
          state.isSyncing = false;
          state.status = state.outbox.length > 0 ? "pending" : "synced";
          features.forEach((feature) => {
            state.featureStatus[feature] = "synced";
          });
          state.outbox.forEach((item) => {
            state.featureStatus[item.feature] = "pending";
          });
        });
      },
      setError: (error) =>
        set((state) => {
          state.lastError = error;
          state.isSyncing = false;
          state.status = "error";
        }),
      reset: () =>
        set((state) => {
          state.outbox = [];
          state.lastSyncVersion = 0;
          state.status = "pending";
          state.featureStatus = {};
          state.lastError = null;
          state.lastSyncedAt = null;
          state.clockOffsetMs = 0;
          state.isSyncing = false;
        }),
    })),
    {
      name: "sync-storage",
      version: 1,
      storage: asyncStorageStorage,
      partialize: (state) => ({
        outbox: state.outbox,
        lastSyncVersion: state.lastSyncVersion,
        status: state.status,
        featureStatus: state.featureStatus,
        lastError: state.lastError,
        lastSyncedAt: state.lastSyncedAt,
        clockOffsetMs: state.clockOffsetMs,
      }),
    },
  ),
);

export const getSyncState = () => useSyncStore.getState();
