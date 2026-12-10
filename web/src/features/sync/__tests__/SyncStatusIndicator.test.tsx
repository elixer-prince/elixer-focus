import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import SyncStatusIndicator from "@/features/sync/components/SyncStatusIndicator";
import { useSyncStore } from "@/features/sync/stores/sync-store";

beforeEach(() => {
  localStorage.clear();
  useSyncStore.getState().reset();
});

describe("SyncStatusIndicator", () => {
  it("AC-24: exposes a status role with a synced label and last synced time", () => {
    useSyncStore.getState().applySyncResult({
      version: 1,
      serverTime: "2026-12-06T00:00:00.000Z",
      clockOffsetMs: 0,
      features: ["tasks"],
    });

    render(<SyncStatusIndicator />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Sync synced"),
    );
    expect(status).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Last synced"),
    );
  });

  it("AC-24: shows not synced yet before the first sync", () => {
    render(<SyncStatusIndicator />);

    expect(screen.getByRole("status")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Not synced yet"),
    );
  });

  it("AC-24: surfaces the error subtype and message when sync failed", () => {
    useSyncStore.getState().setError({
      subtype: "rate_limited",
      message: "Too many sync requests.",
      at: 1,
    });

    render(<SyncStatusIndicator />);

    const label = screen.getByRole("status").getAttribute("aria-label") ?? "";
    expect(label).toContain("Sync error (rate_limited)");
    expect(label).toContain("Too many sync requests.");
  });

  it("AC-24: includes the per feature breakdown in the label", () => {
    useSyncStore.getState().enqueue([
      {
        clientId: "a",
        feature: "tasks",
        op: "upsert",
        entity: { id: "1" },
        queuedAt: 1,
      },
    ]);

    render(<SyncStatusIndicator />);

    expect(screen.getByRole("status")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("tasks: pending"),
    );
  });

  it("AC-24: is keyboard reachable", () => {
    render(<SyncStatusIndicator />);

    expect(screen.getByRole("status")).toHaveAttribute("tabindex", "0");
  });
});
