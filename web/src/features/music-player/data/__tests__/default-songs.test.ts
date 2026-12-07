import { describe, it, expect } from "vitest";

import { defaultSongs } from "../default-songs";

describe("defaultSongs", () => {
  it("is non empty", () => {
    expect(defaultSongs.length).toBeGreaterThan(0);
  });

  it("every song has required fields", () => {
    for (const song of defaultSongs) {
      expect(typeof song.id).toBe("string");
      expect(song.id.length).toBeGreaterThan(0);
      expect(typeof song.title).toBe("string");
      expect(song.title.length).toBeGreaterThan(0);
      expect(typeof song.src).toBe("string");
      expect(song.src).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=/);
      expect(typeof song.isRecommended).toBe("boolean");
      expect(song.createdAt).toBe(0);
      expect(song.updatedAt).toBe(0);
    }
  });

  it("has no duplicate ids", () => {
    const ids = defaultSongs.map((song) => song.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps at least one recommended song", () => {
    const recommended = defaultSongs.filter((song) => song.isRecommended);
    expect(recommended.length).toBeGreaterThan(0);
  });
});
