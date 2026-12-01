import { clearLegacyAccessToken } from "@/features/auth/services/auth-storage";

describe("legacy auth token cleanup", () => {
  beforeEach(() => {
    localStorage.clear();
    clearLegacyAccessToken();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    clearLegacyAccessToken();
  });

  it("removes a bearer token left by the previous web auth flow", () => {
    localStorage.setItem("ACCESS_TOKEN", "legacy-token");

    clearLegacyAccessToken();

    expect(localStorage.getItem("ACCESS_TOKEN")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("does not fail when browser storage rejects removal", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    });

    expect(() => clearLegacyAccessToken()).not.toThrow();
  });
});
