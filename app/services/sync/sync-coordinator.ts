import {
  getSyncState,
  type SyncErrorSubtype,
  type SyncOutboxItem,
} from "./sync-store";
import {
  postSync,
  SyncApiError,
  type SyncEntity,
  type SyncResponse,
} from "./sync-api";
import { getAdapterKeys, syncAdapters } from "./sync-registry";
import { attemptTokenRefresh } from "./token-refresh";

const DEBOUNCE_MS = 2000;
const MAX_BACKOFF_MS = 60_000;
const MIGRATION_MAX_RETRIES = 3;
const MIGRATION_RETRY_DELAY_MS = 5000;

// Mobile coordinator has no BroadcastChannel/Web Lock, so it does not share the
// web SyncCoordinatorMessage type (which includes LEADER_ELECTION).
type SyncCoordinatorMessage =
  | { type: "SYNC_START" }
  | { type: "SYNC_PROGRESS"; feature: string }
  | {
      type: "SYNC_COMPLETE";
      state: SyncResponse;
      version: number;
      serverTime: string;
    }
  | { type: "SYNC_ERROR"; subtype: SyncErrorSubtype; message: string };

type Coordinator = {
  disposed: boolean;
  syncing: boolean;
  applying: boolean;
  flushTimer: ReturnType<typeof setTimeout> | null;
  retryAttempt: number;
  caches: Map<string, Map<string, string>>;
  unsubscribers: Array<() => void>;
};

let activeCoordinator: Coordinator | null = null;
const listeners = new Set<() => void>();

const updateStatus = () => {
  listeners.forEach((listener) => listener());
};

export const subscribeToSyncCoordinator = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const nowIso = () => new Date().toISOString();

const LWW_TIMESTAMP_FIELDS = ["updatedAt", "deletedAt"] as const;

const adjustEntityForClockSkew = (entity: SyncEntity): SyncEntity => {
  const offset = getSyncState().clockOffsetMs;
  if (offset === 0) return entity;
  const adjusted = { ...entity };
  LWW_TIMESTAMP_FIELDS.forEach((field) => {
    const value = adjusted[field];
    if (typeof value !== "string") return;
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      adjusted[field] = new Date(parsed + offset).toISOString();
    }
  });
  return adjusted;
};

const buildPayload = (
  items: SyncOutboxItem[],
): Record<string, SyncEntity[]> => {
  const payload: Record<string, SyncEntity[]> = {};

  items.forEach((item) => {
    if (!payload[item.feature]) payload[item.feature] = [];
    const entity = adjustEntityForClockSkew({ ...item.entity });
    const adapter = syncAdapters.find((a) => a.key === item.feature);
    if (adapter?.singleton) {
      delete entity.id;
    }
    if (item.idempotencyKey !== undefined) {
      entity.idempotencyKey = item.idempotencyKey;
    }
    payload[item.feature].push(entity);
  });

  return payload;
};

const applyMergedState = (state: Record<string, unknown>) => {
  const coordinator = activeCoordinator;
  if (coordinator) coordinator.applying = true;

  syncAdapters.forEach((adapter) => {
    const entities = state[adapter.key];
    if (entities === undefined || entities === null) return;
    if (adapter.singleton) {
      if (typeof entities === "object" && !Array.isArray(entities)) {
        adapter.apply([entities as SyncEntity]);
      }
    } else if (Array.isArray(entities)) {
      adapter.apply(entities as SyncEntity[]);
    }
  });

  if (coordinator) coordinator.applying = false;
};

const scheduleFlush = (immediate = false) => {
  const coordinator = activeCoordinator;
  if (!coordinator || coordinator.syncing) return;
  if (coordinator.flushTimer) {
    if (!immediate) return;
    clearTimeout(coordinator.flushTimer);
  }
  coordinator.flushTimer = setTimeout(
    () => {
      coordinator.flushTimer = null;
      void runSync();
    },
    immediate ? 0 : DEBOUNCE_MS,
  );
};

const scheduleRetry = () => {
  const coordinator = activeCoordinator;
  if (!coordinator || coordinator.syncing) return;
  coordinator.retryAttempt += 1;
  const delay = Math.min(
    MAX_BACKOFF_MS,
    1000 * Math.pow(2, coordinator.retryAttempt),
  );
  coordinator.flushTimer = setTimeout(() => {
    coordinator.flushTimer = null;
    void runSync();
  }, delay);
};

const runSync = async () => {
  const coordinator = activeCoordinator;
  if (!coordinator || coordinator.syncing) return;

  const { outbox, lastSyncVersion } = getSyncState();

  // Migration gate: while lastSyncVersion is 0, only migration may run
  if (lastSyncVersion === 0) {
    void runMigration();
    return;
  }

  const sentIds = outbox.map((item) => item.clientId);

  coordinator.syncing = true;
  coordinator.retryAttempt = 0;
  getSyncState().setSyncing(true);

  try {
    const payload = buildPayload(outbox);
    const response = await postSync({ lastSyncVersion, ...payload });

    applyMergedState(response);
    getSyncState().removeByClientIds(sentIds);
    getSyncState().applySyncResult({
      version: response.serverVersion,
      serverTime: response.serverTime,
      sentAt: Date.now(),
      features: getAdapterKeys(),
    });
  } catch (error) {
    const subtype =
      error instanceof SyncApiError ? error.subtype : "server_error";
    const message =
      error instanceof Error ? error.message : "Sync failed unexpectedly.";

    if (subtype === "unauthorized") {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        coordinator.retryAttempt = 0;
        getSyncState().setSyncing(false);
        coordinator.syncing = false;
        void runSync();
        return;
      }
    }

    getSyncState().setError({ subtype, message, at: Date.now() });
    scheduleRetry();
  } finally {
    coordinator.syncing = false;
    getSyncState().setSyncing(false);
  }
};

const runMigration = async (retryCount = 0) => {
  const coordinator = activeCoordinator;
  if (!coordinator || (coordinator.syncing && retryCount === 0)) return;

  coordinator.syncing = true;
  getSyncState().setSyncing(true);

  const payload: Record<string, SyncEntity[]> = {};
  syncAdapters.forEach((adapter) => {
    payload[adapter.key] = adapter.extract().map(adjustEntityForClockSkew);
  });

  try {
    const response = await postSync({ lastSyncVersion: 0, ...payload });
    applyMergedState(response);
    getSyncState().applySyncResult({
      version: response.serverVersion,
      serverTime: response.serverTime,
      sentAt: Date.now(),
      features: getAdapterKeys(),
    });
    seedCaches();
    scheduleFlush();
    coordinator.syncing = false;
    getSyncState().setSyncing(false);
  } catch (error) {
    const subtype =
      error instanceof SyncApiError ? error.subtype : "server_error";
    const message =
      error instanceof Error ? error.message : "Migration failed.";

    if (subtype === "unauthorized") {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        coordinator.retryAttempt = 0;
        getSyncState().setSyncing(false);
        coordinator.syncing = false;
        void runMigration(retryCount);
        return;
      }
    }

    if (retryCount < MIGRATION_MAX_RETRIES && subtype !== "unauthorized") {
      getSyncState().setError({
        subtype,
        message: `${message} Retrying in ${MIGRATION_RETRY_DELAY_MS / 1000}s...`,
        at: Date.now(),
      });
      getSyncState().setSyncing(true);
      await new Promise((resolve) =>
        setTimeout(resolve, MIGRATION_RETRY_DELAY_MS),
      );
      if (coordinator.disposed) return;
      void runMigration(retryCount + 1);
      return;
    }

    getSyncState().setError({ subtype, message, at: Date.now() });
    coordinator.syncing = false;
    getSyncState().setSyncing(false);
  }
};

const enqueueDiffs = () => {
  const coordinator = activeCoordinator;
  if (!coordinator || coordinator.applying) return;

  let immediate = false;

  syncAdapters.forEach((adapter) => {
    const current = adapter.extract();
    const previous = coordinator.caches.get(adapter.key) ?? new Map();
    const next = new Map<string, string>();
    const items: SyncOutboxItem[] = [];

    const isIdempotencyFeature =
      adapter.key === "completedSessions" || adapter.key === "trackedIntervals";

    if (adapter.singleton) {
      if (current.length > 0) {
        const entity = current[0];
        const entityJson = JSON.stringify(entity);
        const cachedJson = previous.get("singleton");
        if (cachedJson !== entityJson) {
          const { id: _unusedId, ...entityWithoutId } = entity;
          items.push({
            clientId: crypto.randomUUID(),
            feature: adapter.key,
            op: "upsert",
            entity: entityWithoutId,
            ...(isIdempotencyFeature
              ? { idempotencyKey: crypto.randomUUID() }
              : {}),
            queuedAt: Date.now(),
          });
        }
      }
      next.set(
        "singleton",
        current.length > 0 ? JSON.stringify(current[0]) : "",
      );
    } else {
      current.forEach((entity) => {
        const id = String(entity.id);
        const entityJson = JSON.stringify(entity);
        next.set(id, entityJson);
        if (previous.get(id) !== entityJson) {
          items.push({
            clientId: crypto.randomUUID(),
            feature: adapter.key,
            op: "upsert",
            entity,
            ...(isIdempotencyFeature
              ? { idempotencyKey: crypto.randomUUID() }
              : {}),
            queuedAt: Date.now(),
          });
        }
      });

      previous.forEach((_entityJson, id) => {
        if (!next.has(id)) {
          immediate = true;
          items.push({
            clientId: crypto.randomUUID(),
            feature: adapter.key,
            op: "delete",
            entity: { id, deletedAt: nowIso() },
            queuedAt: Date.now(),
          });
        }
      });
    }

    coordinator.caches.set(adapter.key, next);

    if (items.length > 0) {
      getSyncState().enqueue(items);
    }
  });

  if (immediate) scheduleFlush(true);
  else scheduleFlush();
};

const seedCaches = () => {
  const coordinator = activeCoordinator;
  if (!coordinator) return;
  syncAdapters.forEach((adapter) => {
    const cache = new Map<string, string>();
    adapter.extract().forEach((entity) => {
      const key = adapter.singleton ? "singleton" : String(entity.id);
      cache.set(key, JSON.stringify(entity));
    });
    coordinator.caches.set(adapter.key, cache);
  });
};

const startLeaderWork = () => {
  const coordinator = activeCoordinator;
  if (!coordinator) return;
  seedCaches();
  coordinator.unsubscribers = syncAdapters.map((adapter) =>
    adapter.subscribe(() => enqueueDiffs()),
  );

  if (getSyncState().lastSyncVersion === 0) {
    void runMigration();
  } else {
    scheduleFlush();
  }
};

export const startSyncCoordinator = () => {
  if (activeCoordinator) return () => undefined;

  const coordinator: Coordinator = {
    disposed: false,
    syncing: false,
    applying: false,
    flushTimer: null,
    retryAttempt: 0,
    caches: new Map(),
    unsubscribers: [],
  };
  activeCoordinator = coordinator;

  startLeaderWork();

  return () => stopSyncCoordinator(coordinator);
};

const stopSyncCoordinator = (coordinator: Coordinator) => {
  if (coordinator.disposed) return;
  coordinator.disposed = true;
  if (coordinator.flushTimer) clearTimeout(coordinator.flushTimer);
  coordinator.unsubscribers.forEach((unsubscribe) => unsubscribe());
  if (activeCoordinator === coordinator) activeCoordinator = null;
};

export const requestSyncNow = () => {
  const coordinator = activeCoordinator;
  if (coordinator) {
    scheduleFlush(true);
  }
};

// Mobile has a single coordinator instance (no tabs/windows to elect a leader across),
// so this instance is always the leader. Revisit if multi-window mobile (iPad, foldables) is added.
export const isSyncLeader = () => true;
