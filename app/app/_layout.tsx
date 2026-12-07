import "@/services/shared-stores";
import { useSync } from "@/services/sync/useSync";
import { Stack } from "expo-router";

export default function RootLayout() {
  useSync();
  return <Stack />;
}
