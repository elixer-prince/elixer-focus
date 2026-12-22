const activeSounds = new WeakMap<HTMLAudioElement, HTMLAudioElement>();

export function playSound(sound: HTMLAudioElement): void {
  if (!sound) return;

  try {
    stopSound(sound);

    // Retriggering the same media element is unreliable in WebKit: after the
    // first playback, pause() + currentTime = 0 + play() can leave the
    // element silent. Playing a fresh clone per trigger avoids the stale
    // element state while stopSound still stops the active clone through
    // the map, so looping sounds like the end ticking still stop correctly.
    const clone = sound.cloneNode() as HTMLAudioElement;
    clone.loop = sound.loop;
    clone.volume = sound.volume;
    clone.playbackRate = sound.playbackRate;
    clone.muted = sound.muted;
    clone.addEventListener(
      "ended",
      () => {
        if (activeSounds.get(sound) === clone) activeSounds.delete(sound);
      },
      { once: true },
    );
    activeSounds.set(sound, clone);

    clone.play().catch((error) => {
      // The play() promise rejects with AbortError if pause() is called
      // before playback starts. This is expected when the user skips or
      // resets the timer while a sound is starting.
      if (error.name === "AbortError") return;
      // eslint-disable-next-line no-console
      console.error(`Error playing sound: ${sound.src}`, error);
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Error playing sound: ${sound.src}`, error);
  }
}

export function stopSound(sound: HTMLAudioElement): void {
  if (!sound) return;

  try {
    const active = activeSounds.get(sound);
    if (active) {
      active.pause();
      active.currentTime = 0;
      activeSounds.delete(sound);
    }
    sound.pause();
    sound.currentTime = 0;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Error pausing sound: ${sound.src}`, error);
  }
}
