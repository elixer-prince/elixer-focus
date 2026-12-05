import {
  ACCESS_TOKEN_KEY,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "@/features/auth/services/auth-storage";

describe("auth token storage", () => {
  beforeEach(() => {
    localStorage.clear();
    clearAccessToken();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearAccessToken();
  });

  it("stores and reads the bearer token", () => {
    expect(setAccessToken("web-token")).toBe(true);

    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe("web-token");
    expect(getAccessToken()).toBe("web-token");
  });

  it("keeps a token in memory when browser storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    expect(setAccessToken("memory-token")).toBe(false);
    expect(getAccessToken()).toBe("memory-token");
  });

  it("does not fail when browser storage rejects removal", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    expect(() => clearAccessToken()).not.toThrow();
  });
});
