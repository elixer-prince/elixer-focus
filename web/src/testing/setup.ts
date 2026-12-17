import "@testing-library/jest-dom/vitest";

const localStorageItems = new Map<string, string>();
const localStorageMock: Storage = {
  get length() {
    return localStorageItems.size;
  },
  clear: () => localStorageItems.clear(),
  getItem: (key) => localStorageItems.get(key) ?? null,
  key: (index) => [...localStorageItems.keys()][index] ?? null,
  removeItem: (key) => localStorageItems.delete(key),
  setItem: (key, value) => localStorageItems.set(key, value),
};

Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: localStorageMock,
});

class ResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

globalThis.ResizeObserver = ResizeObserver;

// jsdom does not implement window.scrollTo; ScrollRestoration calls it on navigation
window.scrollTo = vi.fn();

// Mock HTMLDialogElement methods not supported by jsdom
HTMLDialogElement.prototype.showModal = vi.fn(function (
  this: HTMLDialogElement,
) {
  this.style.display = "block";
  this.open = true;
});
HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
  this.style.display = "none";
  this.open = false;
});
