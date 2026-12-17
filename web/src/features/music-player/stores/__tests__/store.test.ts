import { describe, it, expect, beforeEach } from "vitest";

import { useMusicPlayerStore } from "../store";
import { defaultSongs } from "../../data/default-songs";

const resetState = () => {
  useMusicPlayerStore.setState({
    chosenSongId: defaultSongs[0].id,
    musicPaused: true,
    showVolumeSlider: false,
    songs: [...defaultSongs],
    volume: 50,
  });
  localStorage.clear();
};

beforeEach(() => {
  resetState();
});

describe("initial state", () => {
  it("uses the separate default playlist when no playlist is persisted", async () => {
    localStorage.clear();
    vi.resetModules();

    const { useMusicPlayerStore: freshStore } = await import("../store");
    const { defaultSongs: freshDefaultSongs } = await import(
      "../../data/default-songs"
    );

    expect(freshStore.getState().songs).toEqual(freshDefaultSongs);
    expect(freshStore.getState().chosenSongId).toBe(freshDefaultSongs[0].id);
  });
});

describe("setVolume", () => {
  it("clamps volume to 0..100", () => {
    useMusicPlayerStore.getState().setVolume(120);
    expect(useMusicPlayerStore.getState().volume).toBe(100);

    useMusicPlayerStore.getState().setVolume(-10);
    expect(useMusicPlayerStore.getState().volume).toBe(0);

    useMusicPlayerStore.getState().setVolume(37);
    expect(useMusicPlayerStore.getState().volume).toBe(37);
  });
});

describe("setMusicPaused", () => {
  it("toggles musicPaused", () => {
    useMusicPlayerStore.getState().setMusicPaused(false);
    expect(useMusicPlayerStore.getState().musicPaused).toBe(false);
    useMusicPlayerStore.getState().setMusicPaused(true);
    expect(useMusicPlayerStore.getState().musicPaused).toBe(true);
  });
});

describe("addSong", () => {
  it("adds a custom song from a YouTube URL", () => {
    useMusicPlayerStore
      .getState()
      .addSong(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "Never Gonna Give You Up",
      );

    const songs = useMusicPlayerStore.getState().songs;
    const added = songs.find((song) => song.id === "dQw4w9WgXcQ");
    expect(added).toMatchObject({
      id: "dQw4w9WgXcQ",
      title: "Never Gonna Give You Up",
      src: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      isCustom: true,
      isRecommended: false,
    });
    expect(typeof added?.createdAt).toBe("number");
    expect(typeof added?.updatedAt).toBe("number");
  });

  it("ignores a URL without a video id", () => {
    const before = useMusicPlayerStore.getState().songs.length;
    useMusicPlayerStore.getState().addSong("https://example.com/not-youtube");
    expect(useMusicPlayerStore.getState().songs.length).toBe(before);
  });

  it("ignores duplicate ids", () => {
    const before = useMusicPlayerStore.getState().songs.length;
    useMusicPlayerStore
      .getState()
      .addSong("https://www.youtube.com/watch?v=" + defaultSongs[0].id);
    expect(useMusicPlayerStore.getState().songs.length).toBe(before);
  });

  it("uses a default title when none is given", () => {
    useMusicPlayerStore
      .getState()
      .addSong("https://www.youtube.com/watch?v=abc123DEF");
    const added = useMusicPlayerStore
      .getState()
      .songs.find((song) => song.id === "abc123DEF");
    expect(added?.title).toBe("Custom song");
  });
});

describe("removeSong", () => {
  it("removes a custom song", () => {
    useMusicPlayerStore
      .getState()
      .addSong("https://www.youtube.com/watch?v=removeMe1", "To remove");
    useMusicPlayerStore.getState().removeSong("removeMe1");
    expect(
      useMusicPlayerStore
        .getState()
        .songs.some((song) => song.id === "removeMe1"),
    ).toBe(false);
  });

  it("does not remove a default song", () => {
    const defaultId = defaultSongs[0].id;
    useMusicPlayerStore.getState().removeSong(defaultId);
    expect(
      useMusicPlayerStore
        .getState()
        .songs.some((song) => song.id === defaultId),
    ).toBe(true);
  });

  it("switches chosen song when the chosen custom song is removed", () => {
    useMusicPlayerStore
      .getState()
      .addSong("https://www.youtube.com/watch?v=chosenCustom", "Chosen");
    useMusicPlayerStore.getState().setChosenSongId("chosenCustom");
    useMusicPlayerStore.getState().removeSong("chosenCustom");

    const state = useMusicPlayerStore.getState();
    expect(state.chosenSongId).not.toBe("chosenCustom");
    expect(state.songs.some((song) => song.id === state.chosenSongId)).toBe(
      true,
    );
  });
});

describe("setChosenSongId", () => {
  it("sets a valid chosen song id", () => {
    useMusicPlayerStore.getState().setChosenSongId(defaultSongs[1].id);
    expect(useMusicPlayerStore.getState().chosenSongId).toBe(
      defaultSongs[1].id,
    );
  });

  it("throws when the id is not in the song list", () => {
    expect(() =>
      useMusicPlayerStore.getState().setChosenSongId("no-such-song"),
    ).toThrow("A song with id no-such-song was not found");
  });
});

describe("setSongs", () => {
  it("replaces the whole song list", () => {
    const replacements = [
      {
        id: "new-1",
        title: "New One",
        src: "https://www.youtube.com/watch?v=new-1",
        isRecommended: false,
        isCustom: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];
    useMusicPlayerStore.getState().setSongs(replacements);
    expect(useMusicPlayerStore.getState().songs).toEqual(replacements);
  });
});
