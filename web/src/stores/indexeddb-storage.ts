import type { PersistStorage, StorageValue } from "zustand/middleware";

import { localStorageStorage } from "./persist-config";

const DATABASE_NAME = "elixer-focus";
const DATABASE_VERSION = 1;
const OBJECT_STORE_NAME = "persisted-stores";
const FALLBACK_KEY_PREFIX = "indexeddb-fallback:";

export type IndexedDbStorageIssue = "fallback" | "load-failed" | "save-failed";

export interface IndexedDbKeyValueBackend {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

type IndexedDbStorageOptions = {
  backend?: IndexedDbKeyValueBackend;
  onIssue?: (issue: IndexedDbStorageIssue, error: unknown) => void;
};

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is not available"));
  }

  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(OBJECT_STORE_NAME)) {
          request.result.createObjectStore(OBJECT_STORE_NAME);
        }
      };

      request.onsuccess = () => {
        request.result.onversionchange = () => {
          request.result.close();
          databasePromise = undefined;
        };
        resolve(request.result);
      };

      request.onerror = () =>
        reject(request.error ?? new Error("Could not open IndexedDB"));
      request.onblocked = () =>
        reject(new Error("IndexedDB access is blocked by another tab"));
    }).catch((error: unknown) => {
      databasePromise = undefined;
      throw error;
    });
  }

  return databasePromise!;
}

const indexedDbBackend: IndexedDbKeyValueBackend = {
  async get(key) {
    const database = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(OBJECT_STORE_NAME, "readonly");
      const request = transaction.objectStore(OBJECT_STORE_NAME).get(key);
      let value: unknown;

      request.onsuccess = () => {
        value = request.result;
      };
      request.onerror = () =>
        reject(request.error ?? new Error("Could not read from IndexedDB"));
      transaction.oncomplete = () => resolve(value);
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("IndexedDB read failed"));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB read was aborted"));
    });
  },

  async set(key, value) {
    const database = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(OBJECT_STORE_NAME, "readwrite");
      transaction.objectStore(OBJECT_STORE_NAME).put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("Could not write to IndexedDB"));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB write was aborted"));
    });
  },

  async delete(key) {
    const database = await openDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction(OBJECT_STORE_NAME, "readwrite");
      transaction.objectStore(OBJECT_STORE_NAME).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          transaction.error ?? new Error("Could not delete from IndexedDB"),
        );
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB delete was aborted"));
    });
  },
};

export function createIndexedDbStorage<S extends object>({
  backend = indexedDbBackend,
  onIssue,
}: IndexedDbStorageOptions = {}): PersistStorage<S, Promise<void>> {
  const reportIssue = (issue: IndexedDbStorageIssue, error: unknown) => {
    try {
      onIssue?.(issue, error);
    } catch {
      // Storage error reporting must not prevent persistence fallback behavior.
    }
  };

  const readLocalValue = (key: string): StorageValue<S> | null => {
    try {
      return localStorageStorage.getItem(key) as StorageValue<S> | null;
    } catch (error) {
      reportIssue("load-failed", error);
      return null;
    }
  };

  const removeLocalValue = (key: string) => {
    try {
      localStorageStorage.removeItem(key);
    } catch {
      // The IndexedDB value remains authoritative if local cleanup is blocked.
    }
  };

  return {
    async getItem(name) {
      const fallbackKey = `${FALLBACK_KEY_PREFIX}${name}`;
      const fallbackValue = readLocalValue(fallbackKey);

      if (fallbackValue) {
        try {
          await backend.set(name, fallbackValue);
          removeLocalValue(fallbackKey);
          removeLocalValue(name);
        } catch (error) {
          reportIssue("fallback", error);
        }
        return fallbackValue;
      }

      try {
        const storedValue = await backend.get(name);
        if (storedValue !== undefined) {
          removeLocalValue(name);
          return storedValue as StorageValue<S>;
        }
      } catch (error) {
        const legacyValue = readLocalValue(name);
        if (legacyValue) {
          reportIssue("fallback", error);
          return legacyValue;
        }
        if (typeof indexedDB !== "undefined") {
          reportIssue("load-failed", error);
        }
        return null;
      }

      const legacyValue = readLocalValue(name);
      if (!legacyValue) return null;

      try {
        await backend.set(name, legacyValue);
        removeLocalValue(name);
      } catch (error) {
        reportIssue("fallback", error);
      }

      return legacyValue;
    },

    async setItem(name, value) {
      const fallbackKey = `${FALLBACK_KEY_PREFIX}${name}`;

      try {
        await backend.set(name, value);
        removeLocalValue(fallbackKey);
        removeLocalValue(name);
      } catch (error) {
        try {
          localStorageStorage.setItem(fallbackKey, value);
          removeLocalValue(name);
          reportIssue("fallback", error);
        } catch (fallbackError) {
          reportIssue("save-failed", fallbackError);
        }
      }
    },

    async removeItem(name) {
      try {
        await backend.delete(name);
      } catch (error) {
        reportIssue("save-failed", error);
      }

      removeLocalValue(`${FALLBACK_KEY_PREFIX}${name}`);
      removeLocalValue(name);
    },
  };
}
