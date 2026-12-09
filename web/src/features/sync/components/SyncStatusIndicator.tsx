import { useSyncStore } from "@/features/sync/stores/sync-store";

const statusColor: Record<string, string> = {
  synced: "bg-success",
  pending: "bg-warning animate-pulse",
  error: "bg-error",
};

const SyncStatusIndicator = () => {
  const status = useSyncStore((state) => state.status);
  const lastError = useSyncStore((state) => state.lastError);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const featureStatus = useSyncStore((state) => state.featureStatus);

  const featureBreakdown = Object.entries(featureStatus)
    .map(([feature, featureState]) => `${feature}: ${featureState}`)
    .join(", ");
  const lastSynced = lastSyncedAt
    ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
    : "Not synced yet";
  const label =
    status === "error" && lastError
      ? `Sync error (${lastError.subtype}): ${lastError.message}. ${lastSynced}`
      : `Sync ${status}. ${lastSynced}${featureBreakdown ? `. ${featureBreakdown}` : ""}`;

  return (
    <span
      role="status"
      aria-label={label}
      tabIndex={0}
      title={label}
      className="inline-flex h-4 w-4 items-center justify-center rounded-full"
    >
      <span
        className={`h-2.5 w-2.5 rounded-full transition-colors duration-500 ${statusColor[status] ?? "bg-base-content"}`}
      />
    </span>
  );
};

export default SyncStatusIndicator;
