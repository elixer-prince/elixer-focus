import { clearAccessToken } from "./axios-client";
import { clearCredentials } from "./token-refresh";
import { wipeSyncedData } from "./useSync";

export const signOut = async (): Promise<void> => {
  await clearAccessToken();
  await clearCredentials();
  wipeSyncedData();
};
