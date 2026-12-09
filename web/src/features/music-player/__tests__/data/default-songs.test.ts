import { defaultSongs } from "@/features/music-player/data/default-songs";

describe("defaultSongs", () => {
  it("contains no duplicate song ids", () => {
    const ids = defaultSongs.map((song) => song.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every song a non empty title and a src matching its id", () => {
    for (const song of defaultSongs) {
      expect(song.title.trim().length).toBeGreaterThan(0);
      expect(song.src).toBe(`https://www.youtube.com/watch?v=${song.id}`);
    }
  });

  it("marks every song with a boolean isRecommended flag", () => {
    for (const song of defaultSongs) {
      expect(typeof song.isRecommended).toBe("boolean");
    }
  });

  it("does not mark any default song as custom", () => {
    for (const song of defaultSongs) {
      expect(song.isCustom).not.toBe(true);
    }
  });

  it("keeps the removed Linkin Park VOL 1 mix out of the defaults", () => {
    expect(defaultSongs.some((song) => song.id === "2ojMshIhLmw")).toBe(false);
    expect(defaultSongs.some((song) => song.id === "ihe1QbeGt7U")).toBe(true);
  });
});
