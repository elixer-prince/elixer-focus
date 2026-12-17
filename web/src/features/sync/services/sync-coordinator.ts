import {
  getSyncState,
  useSyncStore,
  type SyncErrorSubtype,
  type SyncOutboxItem,
} from "@/features/sync/stores/sync-store";
import {
  postSync,
  SyncApiError,
  type SyncEntity,
  type SyncResponse,
} from "@/features/sync/services/sync-api";
import {
  getAdapterKeys,
  syncAdapters,
} from "@/features/sync/services/sync-registry";
import { useBackgroundStore } from "@/features/backgrounds/stores/background-store";
import { useThemeStore } from "@/stores/theme";

const LOCK_NAME = "elixer-focus-sync-coordinator";
const CHANNEL_NAME = "elixer-focus-sync";
const DEBOUNCE_MS = 2000;
const MAX_BACKOFF_MS = 60_000;
const MIGRATION_MAX_RETRIES = 3;
const MIGRATION_RETRY_DELAY_MS = 5000;

type SyncCoordinatorMessage =
  | { type: "LEADER_ELECTION" }
  | { type: "request-sync" }
  | { type: "SYNC_START" }
  | { type: "SYNC_PROGRESS"; feature: string }
  | {
      type: "SYNC_COMPLETE";
      state: SyncResponse;
      version: number;
      serverTime: string;
      clockOffsetMs?: number;
      backgroundInitialSyncComplete?: boolean;
    }
  | { type: "SYNC_ERROR"; subtype: SyncErrorSubtype; message: string };

export type SyncCoordinatorStatus = {
  ready: boolean;
  supported: boolean;
  isLeader: boolean;
};

const defaultStatus: SyncCoordinatorStatus = {
  ready: false,
  supported: true,
  isLeader: false,
};

let coordinatorStatus = defaultStatus;
const listeners = new Set<() => void>();

type Coordinator = {
  channel: BroadcastChannel | null;
  disposed: boolean;
  isLeader: boolean;
  releaseLock: (() => void) | null;
  syncing: boolean;
  applying: boolean;
  flushTimer: ReturnType<typeof setTimeout> | null;
  retryAttempt: number;
  caches: Map<string, Map<string, string>>;
  unsubscribers: Array<() => void>;
};

let activeCoordinator: Coordinator | null = null;

const updateStatus = (status: SyncCoordinatorStatus) => {
  coordinatorStatus = status;
  listeners.forEach((listener) => listener());
};

export const getSyncCoordinatorStatus = () => coordinatorStatus;

export const subscribeToSyncCoordinator = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const generateId = (): string => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const broadcast = (message: SyncCoordinatorMessage) => {
  activeCoordinator?.channel?.postMessage(message);
};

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

const replaceThemeOutboxWithCurrentSelection = () => {
  const adapter = syncAdapters.find((item) => item.key === "themeSettings");
  const entity = adapter?.extract()[0];
  if (!entity) return;

  const pendingThemeItems = getSyncState().outbox.filter(
    (item) => item.feature === "themeSettings",
  );
  if (pendingThemeItems.length > 0) {
    getSyncState().removeByClientIds(
      pendingThemeItems.map((item) => item.clientId),
    );
  }

  getSyncState().enqueue([
    {
      clientId: generateId(),
      feature: "themeSettings",
      op: "upsert",
      entity,
      queuedAt: Date.now(),
    },
  ]);
  useThemeStore.setState({
    themeSyncNeedsPush: false,
    themeSelectionChangedDuringSync: false,
  });
};

const enqueueInitialThemeSync = (): boolean => {
  if (useThemeStore.getState().themeSyncInitialized) return false;

  const hasInitialTheme = getSyncState().outbox.some(
    (item) =>
      item.feature === "themeSettings" && item.entity.initialSync === true,
  );
  if (hasInitialTheme) return false;

  const adapter = syncAdapters.find((item) => item.key === "themeSettings");
  const entity = adapter?.extract()[0];
  if (!entity) return false;

  getSyncState().enqueue([
    {
      clientId: generateId(),
      feature: "themeSettings",
      op: "upsert",
      entity: { ...entity, initialSync: true },
      queuedAt: Date.now(),
    },
  ]);

  return true;
};

const applyMergedState = async (
  state: Record<string, unknown>,
  clockOffsetMs = getSyncState().clockOffsetMs,
) => {
  const coordinator = activeCoordinator;
  const themeWasInitialized = useThemeStore.getState().themeSyncInitialized;
  if (coordinator) coordinator.applying = true;

  try {
    for (const adapter of syncAdapters) {
      const entities = state[adapter.key];
      // null only occurs for singleton features when the server has no row yet;
      // non-singleton features arrive as arrays (possibly empty).
      if (entities === undefined) continue;
      if (entities === null) {
        if (
          adapter.key === "backgroundSettings" &&
          !useBackgroundStore.getState().backgroundSyncInitialized
        ) {
          await adapter.apply([], { clockOffsetMs });
        }
        continue;
      }
      if (adapter.singleton) {
        if (typeof entities === "object" && !Array.isArray(entities)) {
          await adapter.apply([entities as SyncEntity], { clockOffsetMs });
        }
      } else if (Array.isArray(entities)) {
        await adapter.apply(entities as SyncEntity[], { clockOffsetMs });
      }
    }

    const themeStore = useThemeStore.getState();
    if (themeStore.themeSelectionChangedDuringSync) {
      useThemeStore.setState({ themeSyncNeedsPush: true });
    }

    const resolvedThemeInitialization =
      !themeWasInitialized && themeStore.themeSyncInitialized;
    if (themeStore.themeSyncNeedsPush) {
      replaceThemeOutboxWithCurrentSelection();
    } else if (resolvedThemeInitialization) {
      const pendingThemeItems = getSyncState().outbox.filter(
        (item) => item.feature === "themeSettings",
      );
      if (pendingThemeItems.length > 0) {
        getSyncState().removeByClientIds(
          pendingThemeItems.map((item) => item.clientId),
        );
      }
    }

    if (coordinator) seedCaches();
  } finally {
    if (coordinator) coordinator.applying = false;
  }
};

const scheduleFlush = (immediate = false) => {
  const coordinator = activeCoordinator;
  if (!coordinator || !coordinator.isLeader) return;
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
  if (!coordinator || !coordinator.isLeader) return;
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
  if (!coordinator || !coordinator.isLeader || coordinator.syncing) return;

  const lastSyncVersion = getSyncState().lastSyncVersion;

  // Migration gate: while lastSyncVersion is 0, only migration may run
  if (lastSyncVersion === 0) {
    void runMigration();
    return;
  }

  if (useThemeStore.getState().themeSyncNeedsPush) {
    replaceThemeOutboxWithCurrentSelection();
  }
  enqueueInitialThemeSync();

  const outbox = getSyncState().outbox;
  const initialThemeItem = outbox.find(
    (item) =>
      item.feature === "themeSettings" && item.entity.initialSync === true,
  );
  const itemsToSend =
    initialThemeItem && !useThemeStore.getState().themeSyncInitialized
      ? outbox.filter(
          (item) =>
            item.feature !== "themeSettings" || item === initialThemeItem,
        )
      : outbox;

  const sentIds = itemsToSend.map((item) => item.clientId);
  const backgroundInitialSync =
    !useBackgroundStore.getState().backgroundSyncInitialized;

  coordinator.syncing = true;
  coordinator.retryAttempt = 0;
  getSyncState().setSyncing(true);
  broadcast({ type: "SYNC_START" });

  try {
    const themeState = useThemeStore.getState();
    if (!themeState.themeSyncInitialized && initialThemeItem) {
      useThemeStore.setState({ themeSyncRequestStarted: true });
    }
    useThemeStore.setState({ themeSyncRequestInFlight: true });

    const payload = buildPayload(itemsToSend);
    const localTimeAtSend = Date.now();
    const response = await postSync({
      lastSyncVersion,
      ...payload,
      ...(backgroundInitialSync ? { backgroundInitialSync: true } : {}),
    });
    const clockOffsetMs = Date.parse(response.serverTime) - localTimeAtSend;

    await applyMergedState(response, clockOffsetMs);
    if (backgroundInitialSync) {
      useBackgroundStore.getState().markInitialSyncComplete();
    }
    getSyncState().removeByClientIds(sentIds);
    getSyncState().applySyncResult({
      version: response.serverVersion,
      serverTime: response.serverTime,
      sentAt: localTimeAtSend,
      features: getAdapterKeys(),
    });

    broadcast({
      type: "SYNC_COMPLETE",
      state: response,
      version: response.serverVersion,
      serverTime: response.serverTime,
      clockOffsetMs,
      backgroundInitialSyncComplete: backgroundInitialSync,
    });

    if (getSyncState().outbox.length > 0) scheduleFlush();
  } catch (error) {
    const subtype =
      error instanceof SyncApiError ? error.subtype : "server_error";
    const message =
      error instanceof Error ? error.message : "Sync failed unexpectedly.";
    getSyncState().setError({ subtype, message, at: Date.now() });
    broadcast({ type: "SYNC_ERROR", subtype, message });
    scheduleRetry();
  } finally {
    useThemeStore.setState({ themeSyncRequestInFlight: false });
    coordinator.syncing = false;
    getSyncState().setSyncing(false);
  }
};

const runMigration = async (retryCount = 0) => {
  const coordinator = activeCoordinator;
  if (
    !coordinator ||
    !coordinator.isLeader ||
    (coordinator.syncing && retryCount === 0)
  )
    return;

  coordinator.syncing = true;
  getSyncState().setSyncing(true);

  const payload: Record<string, SyncEntity[]> = {};
  syncAdapters.forEach((adapter) => {
    const entities = adapter.extract();
    if (adapter.singleton && entities.length === 0) return;
    const initialThemeSync =
      adapter.key === "themeSettings" &&
      !useThemeStore.getState().themeSyncInitialized;
    payload[adapter.key] = entities.map((entity) =>
      adjustEntityForClockSkew(
        initialThemeSync ? { ...entity, initialSync: true } : entity,
      ),
    );
  });

  const backgroundInitialSync =
    !useBackgroundStore.getState().backgroundSyncInitialized;

  try {
    const initialThemeSync = !useThemeStore.getState().themeSyncInitialized;
    if (initialThemeSync) {
      useThemeStore.setState({ themeSyncRequestStarted: true });
    }
    useThemeStore.setState({ themeSyncRequestInFlight: true });

    const localTimeAtSend = Date.now();
    const response = await postSync({
      lastSyncVersion: 0,
      ...payload,
      ...(backgroundInitialSync ? { backgroundInitialSync: true } : {}),
    });
    const clockOffsetMs = Date.parse(response.serverTime) - localTimeAtSend;
    await applyMergedState(response, clockOffsetMs);
    if (backgroundInitialSync) {
      useBackgroundStore.getState().markInitialSyncComplete();
    }
    useThemeStore.setState({ themeSyncRequestInFlight: false });
    getSyncState().applySyncResult({
      version: response.serverVersion,
      serverTime: response.serverTime,
      sentAt: localTimeAtSend,
      features: getAdapterKeys(),
    });
    seedCaches();
    broadcast({
      type: "SYNC_COMPLETE",
      state: response,
      version: response.serverVersion,
      serverTime: response.serverTime,
      clockOffsetMs,
      backgroundInitialSyncComplete: backgroundInitialSync,
    });
    scheduleFlush();
    coordinator.syncing = false;
    getSyncState().setSyncing(false);
  } catch (error) {
    useThemeStore.setState({ themeSyncRequestInFlight: false });
    const subtype =
      error instanceof SyncApiError ? error.subtype : "server_error";
    const message =
      error instanceof Error ? error.message : "Migration failed.";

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
    broadcast({ type: "SYNC_ERROR", subtype, message });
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
            clientId: generateId(),
            feature: adapter.key,
            op: "upsert",
            entity: entityWithoutId,
            ...(isIdempotencyFeature ? { idempotencyKey: generateId() } : {}),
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
            clientId: generateId(),
            feature: adapter.key,
            op: "upsert",
            entity,
            ...(isIdempotencyFeature ? { idempotencyKey: generateId() } : {}),
            queuedAt: Date.now(),
          });
        }
      });

      if (!adapter.skipDeletes) {
        previous.forEach((_entityJson, id) => {
          if (!next.has(id)) {
            immediate = true;
            items.push({
              clientId: generateId(),
              feature: adapter.key,
              op: "delete",
              entity: { id, deletedAt: new Date().toISOString() },
              // Deletes are idempotent by entity id, so no idempotencyKey is needed.
              queuedAt: Date.now(),
            });
          }
        });
      }
    }

    coordinator.caches.set(adapter.key, next);

    if (items.length > 0) {
      // Idempotency keys are generated per change detection; append only entities
      // are created once, so re extraction should not produce duplicates.
      getSyncState().enqueue(items);
      items.forEach((item) =>
        broadcast({ type: "SYNC_PROGRESS", feature: item.feature }),
      );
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

const handleFollowerMessage = (message: SyncCoordinatorMessage) => {
  if (message.type === "SYNC_COMPLETE") {
    const serverTime = Date.parse(message.serverTime);
    const clockOffsetMs =
      typeof message.clockOffsetMs === "number" &&
      Number.isFinite(message.clockOffsetMs)
        ? message.clockOffsetMs
        : Number.isFinite(serverTime)
          ? serverTime - Date.now()
          : 0;

    void applyMergedState(message.state, clockOffsetMs)
      .then(() => {
        if (message.backgroundInitialSyncComplete) {
          useBackgroundStore.getState().markInitialSyncComplete();
        }
        useSyncStore.getState().applySyncResult({
          version: message.version,
          serverTime: message.serverTime,
          sentAt: Date.parse(message.serverTime) - clockOffsetMs,
          features: getAdapterKeys(),
        });
      })
      .catch((error: unknown) => {
        useSyncStore.getState().setError({
          subtype: "server_error",
          message:
            error instanceof Error
              ? error.message
              : "Failed to apply synced account state.",
          at: Date.now(),
        });
      });
  } else if (message.type === "SYNC_ERROR") {
    useSyncStore.getState().setError({
      subtype: message.subtype,
      message: message.message,
      at: Date.now(),
    });
  }
};

export const startSyncCoordinator = () => {
  if (activeCoordinator) return () => undefined;

  const supported =
    typeof window !== "undefined" &&
    typeof BroadcastChannel !== "undefined" &&
    "locks" in navigator;

  const coordinator: Coordinator = {
    channel: supported ? new BroadcastChannel(CHANNEL_NAME) : null,
    disposed: false,
    isLeader: false,
    releaseLock: null,
    syncing: false,
    applying: false,
    flushTimer: null,
    retryAttempt: 0,
    caches: new Map(),
    unsubscribers: [],
  };
  activeCoordinator = coordinator;

  if (!supported) {
    coordinator.isLeader = true;
    updateStatus({ ready: true, supported: false, isLeader: true });
    startLeaderWork();
    return () => stopSyncCoordinator(coordinator);
  }

  updateStatus({ ready: false, supported: true, isLeader: false });
  coordinator.channel!.onmessage = (
    event: MessageEvent<SyncCoordinatorMessage>,
  ) => {
    const message = event.data;

    if (message.type === "request-sync") {
      if (coordinator.isLeader) scheduleFlush(true);
      return;
    }

    if (!coordinator.isLeader) handleFollowerMessage(message);
  };
  coordinator.channel!.postMessage({
    type: "LEADER_ELECTION",
  } satisfies SyncCoordinatorMessage);

  void navigator.locks
    .request(LOCK_NAME, async () => {
      if (coordinator.disposed) return;
      coordinator.isLeader = true;
      updateStatus({ ready: true, supported: true, isLeader: true });
      startLeaderWork();
      await new Promise<void>((resolve) => {
        coordinator.releaseLock = resolve;
      });
      coordinator.isLeader = false;
      if (!coordinator.disposed)
        updateStatus({ ready: false, supported: true, isLeader: false });
    })
    .catch(() => {
      if (coordinator.disposed) return;
      coordinator.channel?.close();
      coordinator.channel = null;
      coordinator.isLeader = true;
      updateStatus({ ready: true, supported: false, isLeader: true });
      startLeaderWork();
    });

  return () => stopSyncCoordinator(coordinator);
};

const stopSyncCoordinator = (coordinator: Coordinator) => {
  if (coordinator.disposed) return;
  coordinator.disposed = true;
  coordinator.releaseLock?.();
  if (coordinator.flushTimer) clearTimeout(coordinator.flushTimer);
  coordinator.unsubscribers.forEach((unsubscribe) => unsubscribe());
  coordinator.channel?.close();
  if (activeCoordinator === coordinator) activeCoordinator = null;
  updateStatus(defaultStatus);
};

export const requestSyncNow = () => {
  const coordinator = activeCoordinator;
  if (coordinator?.isLeader) {
    scheduleFlush(true);
    return;
  }
  coordinator?.channel?.postMessage({
    type: "request-sync",
  } satisfies SyncCoordinatorMessage);
};

export const isSyncLeader = () =>
  !activeCoordinator ||
  !coordinatorStatus.supported ||
  coordinatorStatus.isLeader;
