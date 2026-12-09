import * as SecureStore from "expo-secure-store";

import axiosClient, { getAccessToken } from "./axios-client";
import { onUnauthorized } from "./unauthorized-channel";

const secureStore = (SecureStore as unknown as { __store: Map<string, string> })
  .__store;

const responseErrorHandler = axiosClient.interceptors.response.handlers?.[0]
  ?.rejected as (error: unknown) => Promise<unknown>;

describe("axios-client unauthorized handling", () => {
  let cleanups: Array<() => void> = [];

  beforeEach(() => {
    secureStore.clear();
  });

  afterEach(() => {
    cleanups.forEach((cleanup) => cleanup());
    cleanups = [];
  });

  it("clears the access token and emits unauthorized on a 401", async () => {
    await SecureStore.setItemAsync("access_token", "a1");
    const listener = jest.fn();
    cleanups.push(onUnauthorized(listener));

    await expect(
      responseErrorHandler({ response: { status: 401 } }),
    ).rejects.toBeDefined();

    await expect(getAccessToken()).resolves.toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not emit unauthorized for a non 401 error", async () => {
    const listener = jest.fn();
    cleanups.push(onUnauthorized(listener));

    await expect(
      responseErrorHandler({ response: { status: 500 } }),
    ).rejects.toBeDefined();

    expect(listener).not.toHaveBeenCalled();
  });
});
