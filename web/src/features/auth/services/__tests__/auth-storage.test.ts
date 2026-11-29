import {
  clearAccessToken,
  getAccessToken,
  storeAccessToken,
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

  it("persists only the access token when browser storage is available", () => {
    expect(storeAccessToken("web-token")).toBe(true);
    expect(getAccessToken()).toBe("web-token");
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem("ACCESS_TOKEN")).toBe("web-token");
  });

  it("keeps the token in memory when browser storage rejects writes", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    expect(storeAccessToken("memory-token")).toBe(false);
    expect(getAccessToken()).toBe("memory-token");

    clearAccessToken();
    expect(getAccessToken()).toBeNull();
  });
});
