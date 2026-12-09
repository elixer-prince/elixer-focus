import { describe, it, expect } from "vitest";

import {
  convertMillisecondsToSeconds,
  convertMinutesToMilliseconds,
  convertMinutesToSeconds,
  convertSecondsToMilliseconds,
  convertSecondsToMinutes,
  getCurrentTimestamp,
  stampSyncedEntities,
  stampSyncedSingleton,
  type TimestampedEntity,
} from "../utils";

type TestEntity = TimestampedEntity & { note?: string };

describe("getCurrentTimestamp", () => {
  it("returns a number", () => {
    expect(typeof getCurrentTimestamp()).toBe("number");
  });
});

describe("convertMinutesToSeconds", () => {
  it("multiplies minutes by 60", () => {
    expect(convertMinutesToSeconds(5)).toBe(300);
    expect(convertMinutesToSeconds(0)).toBe(0);
    expect(convertMinutesToSeconds(1.5)).toBe(90);
  });
});

describe("convertMinutesToMilliseconds", () => {
  it("multiplies minutes by 60000", () => {
    expect(convertMinutesToMilliseconds(5)).toBe(300000);
    expect(convertMinutesToMilliseconds(1)).toBe(60000);
  });
});

describe("convertSecondsToMinutes", () => {
  it("divides seconds by 60", () => {
    expect(convertSecondsToMinutes(120)).toBe(2);
    expect(convertSecondsToMinutes(90)).toBe(1.5);
  });
});

describe("convertSecondsToMilliseconds", () => {
  it("multiplies seconds by 1000", () => {
    expect(convertSecondsToMilliseconds(90)).toBe(90000);
    expect(convertSecondsToMilliseconds(1)).toBe(1000);
  });
});

describe("convertMillisecondsToSeconds", () => {
  it("divides milliseconds by 1000", () => {
    expect(convertMillisecondsToSeconds(60000)).toBe(60);
    expect(convertMillisecondsToSeconds(1000)).toBe(1);
  });
});

describe("stampSyncedEntities", () => {
  it("stamps createdAt and updatedAt on entities without a previous", () => {
    const previous: TestEntity[] = [];
    const next: TestEntity[] = [{ id: "a" }, { id: "b" }];
    const now = 1000;

    const stamped = stampSyncedEntities(previous, next, now);

    expect(stamped).toHaveLength(2);
    expect(stamped[0].createdAt).toBe(1000);
    expect(stamped[0].updatedAt).toBe(1000);
    expect(stamped[1].createdAt).toBe(1000);
    expect(stamped[1].updatedAt).toBe(1000);
  });

  it("preserves createdAt and updates updatedAt when content changed", () => {
    const previous: TestEntity[] = [
      { id: "a", createdAt: 100, updatedAt: 100, note: "old" },
    ];
    const next: TestEntity[] = [
      { id: "a", createdAt: 100, updatedAt: 100, note: "new" },
    ];
    const now = 500;

    const stamped = stampSyncedEntities(previous, next, now);

    expect(stamped[0].createdAt).toBe(100);
    expect(stamped[0].updatedAt).toBe(500);
  });

  it("keeps updatedAt when content is unchanged", () => {
    const previous: TestEntity[] = [
      { id: "a", createdAt: 100, updatedAt: 200, note: "same" },
    ];
    const next: TestEntity[] = [
      { id: "a", createdAt: 100, updatedAt: 200, note: "same" },
    ];
    const now = 500;

    const stamped = stampSyncedEntities(previous, next, now);

    expect(stamped[0].createdAt).toBe(100);
    expect(stamped[0].updatedAt).toBe(200);
  });
});

describe("stampSyncedSingleton", () => {
  it("stamps a singleton with no previous", () => {
    const next: TestEntity = { id: "a", note: "x" };
    const now = 1000;

    const stamped = stampSyncedSingleton(null, next, now);

    expect(stamped.createdAt).toBe(1000);
    expect(stamped.updatedAt).toBe(1000);
  });

  it("preserves createdAt and updates updatedAt when content changed", () => {
    const previous: TestEntity = {
      id: "a",
      createdAt: 100,
      updatedAt: 100,
      note: "old",
    };
    const next: TestEntity = {
      id: "a",
      createdAt: 100,
      updatedAt: 100,
      note: "new",
    };
    const now = 500;

    const stamped = stampSyncedSingleton(previous, next, now);

    expect(stamped.createdAt).toBe(100);
    expect(stamped.updatedAt).toBe(500);
  });

  it("keeps updatedAt when content is unchanged", () => {
    const previous: TestEntity = {
      id: "a",
      createdAt: 100,
      updatedAt: 200,
      note: "same",
    };
    const next: TestEntity = {
      id: "a",
      createdAt: 100,
      updatedAt: 200,
      note: "same",
    };
    const now = 500;

    const stamped = stampSyncedSingleton(previous, next, now);

    expect(stamped.createdAt).toBe(100);
    expect(stamped.updatedAt).toBe(200);
  });
});
