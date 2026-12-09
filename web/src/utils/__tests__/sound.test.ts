import { playSound, stopSound } from "@/utils/sound";

describe("sound utilities", () => {
  let mockAudio: HTMLAudioElement;
  let mockClone: HTMLAudioElement;
  let playPromise: Promise<void>;
  let playReject: (reason: unknown) => void;
  let playResolve: () => void;

  const createMockAudio = () => {
    const element = {
      pause: vi.fn(),
      play: vi.fn(() => playPromise),
      addEventListener: vi.fn(),
      currentTime: 0,
      loop: false,
      volume: 1,
      playbackRate: 1,
      muted: false,
      src: "mock-audio.mp3",
      cloneNode: vi.fn(),
    } as unknown as HTMLAudioElement;
    (element.cloneNode as ReturnType<typeof vi.fn>).mockImplementation(
      () => mockClone,
    );
    return element;
  };

  beforeEach(() => {
    playReject = () => {};
    playResolve = () => {};
    playPromise = new Promise((resolve, reject) => {
      playResolve = resolve;
      playReject = reject;
    });

    mockClone = createMockAudio();
    mockAudio = createMockAudio();
    (mockClone.cloneNode as ReturnType<typeof vi.fn>).mockImplementation(
      () => mockClone,
    );
  });

  describe("playSound", () => {
    it("should do nothing when sound is null", () => {
      playSound(null as unknown as HTMLAudioElement);
      expect(mockAudio.play).not.toHaveBeenCalled();
      expect(mockClone.play).not.toHaveBeenCalled();
    });

    it("should pause and reset the sound before playing", () => {
      playSound(mockAudio);
      expect(mockAudio.pause).toHaveBeenCalled();
      expect(mockAudio.currentTime).toBe(0);
      expect(mockClone.play).toHaveBeenCalled();
    });

    it("should play a fresh clone instead of retriggering the element", () => {
      playSound(mockAudio);
      expect(mockAudio.cloneNode).toHaveBeenCalled();
      expect(mockAudio.play).not.toHaveBeenCalled();
      expect(mockClone.play).toHaveBeenCalledTimes(1);
    });

    it("should copy loop, volume, playbackRate, and muted to the clone", () => {
      mockAudio.loop = true;
      mockAudio.volume = 0.5;
      mockAudio.playbackRate = 1.5;
      mockAudio.muted = true;

      playSound(mockAudio);

      expect(mockClone.loop).toBe(true);
      expect(mockClone.volume).toBe(0.5);
      expect(mockClone.playbackRate).toBe(1.5);
      expect(mockClone.muted).toBe(true);
    });

    it("should stop the previous clone when replaying", () => {
      playSound(mockAudio);
      const firstClone = mockClone;

      const secondClone = createMockAudio();
      (mockAudio.cloneNode as ReturnType<typeof vi.fn>).mockImplementation(
        () => secondClone,
      );
      playSound(mockAudio);

      expect(firstClone.pause).toHaveBeenCalled();
      expect(secondClone.play).toHaveBeenCalled();
    });

    it("should not throw when play() resolves successfully", async () => {
      playSound(mockAudio);
      await Promise.resolve();
      playResolve();
      await Promise.resolve();
    });

    it("should silently ignore AbortError from play()", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const abortError = new DOMException(
        "The play() request was interrupted by a call to pause().",
        "AbortError",
      );
      playReject(abortError);

      playSound(mockAudio);
      await Promise.resolve();
      await Promise.resolve();

      expect(errorSpy).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("should log non-AbortError errors from play()", async () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const otherError = new Error("Network error");
      playReject(otherError);

      playSound(mockAudio);
      await Promise.resolve();
      await Promise.resolve();

      expect(errorSpy).toHaveBeenCalledWith(
        `Error playing sound: ${mockAudio.src}`,
        otherError,
      );
      errorSpy.mockRestore();
    });

    it("should log synchronous errors from play()", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      (mockClone.play as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("Sync error");
      });

      playSound(mockAudio);

      expect(errorSpy).toHaveBeenCalledWith(
        `Error playing sound: ${mockAudio.src}`,
        expect.any(Error),
      );
      errorSpy.mockRestore();
    });
  });

  describe("stopSound", () => {
    it("should do nothing when sound is null", () => {
      stopSound(null as unknown as HTMLAudioElement);
    });

    it("should pause and reset currentTime", () => {
      stopSound(mockAudio);
      expect(mockAudio.pause).toHaveBeenCalled();
      expect(mockAudio.currentTime).toBe(0);
    });

    it("should stop the active clone played through playSound", () => {
      playSound(mockAudio);
      const clone = mockClone;

      stopSound(mockAudio);

      expect(clone.pause).toHaveBeenCalled();
      expect(clone.currentTime).toBe(0);
    });

    it("should log errors from pause()", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      (mockAudio.pause as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error("Pause error");
      });

      stopSound(mockAudio);

      expect(errorSpy).toHaveBeenCalledWith(
        `Error pausing sound: ${mockAudio.src}`,
        expect.any(Error),
      );
      errorSpy.mockRestore();
    });
  });
});
