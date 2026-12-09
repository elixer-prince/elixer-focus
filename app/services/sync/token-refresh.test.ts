import axios from "axios";
import * as SecureStore from "expo-secure-store";

import { getAccessToken } from "./axios-client";
import {
  attemptTokenRefresh,
  clearRefreshToken,
  getRefreshToken,
  refreshAccessToken,
  setRefreshToken,
} from "./token-refresh";

const mockedPost = jest.spyOn(axios, "post");

const secureStore = (SecureStore as unknown as { __store: Map<string, string> })
  .__store;

describe("token-refresh", () => {
  beforeEach(() => {
    secureStore.clear();
    mockedPost.mockReset();
  });

  it("stores and reads the refresh token through secure store", async () => {
    await setRefreshToken("r1");
    await expect(getRefreshToken()).resolves.toBe("r1");

    await clearRefreshToken();
    await expect(getRefreshToken()).resolves.toBeNull();
  });

  it("returns null when there is no refresh token", async () => {
    await expect(refreshAccessToken()).resolves.toBeNull();
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it("posts to the flat refresh endpoint the backend exposes", async () => {
    await setRefreshToken("r1");
    mockedPost.mockResolvedValue({
      data: { success: true, data: { token: "a1" } },
    });

    await refreshAccessToken();

    expect(mockedPost).toHaveBeenCalledWith(
      "http://localhost:8000/api/refresh",
      { refresh_token: "r1" },
    );
  });

  it("stores the new access token and returns it on success", async () => {
    await setRefreshToken("r1");
    mockedPost.mockResolvedValue({
      data: { success: true, data: { token: "a1" } },
    });

    await expect(refreshAccessToken()).resolves.toBe("a1");
    await expect(getAccessToken()).resolves.toBe("a1");
  });

  it("rotates the refresh token when the response includes a new one", async () => {
    await setRefreshToken("r1");
    mockedPost.mockResolvedValue({
      data: { success: true, data: { token: "a1", refresh_token: "r2" } },
    });

    await refreshAccessToken();

    await expect(getRefreshToken()).resolves.toBe("r2");
  });

  it("returns null when the response is not successful", async () => {
    await setRefreshToken("r1");
    mockedPost.mockResolvedValue({ data: { success: false } });

    await expect(refreshAccessToken()).resolves.toBeNull();
  });

  it("returns null when the refresh request throws", async () => {
    await setRefreshToken("r1");
    mockedPost.mockRejectedValue(new Error("network"));

    await expect(refreshAccessToken()).resolves.toBeNull();
  });

  it("attemptTokenRefresh reports whether a new token was issued", async () => {
    await setRefreshToken("r1");
    mockedPost.mockResolvedValue({
      data: { success: true, data: { token: "a1" } },
    });
    await expect(attemptTokenRefresh()).resolves.toBe(true);

    mockedPost.mockResolvedValue({ data: { success: false } });
    await expect(attemptTokenRefresh()).resolves.toBe(false);
  });
});
