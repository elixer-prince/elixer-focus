# Music Player

## Overview

Floating YouTube based music player for the focus timer. It plays a list of recommended default songs or user added YouTube links, with play, pause, volume, and a custom playlist. Playback runs through the YouTube IFrame API, which brings browser autoplay rules and cross tab state sync that the rest of the app does not have.

## Key files

| File                      | Owns                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `stores/store.ts`         | Versioned Zustand store: songs, chosenSongId, volume, and the merge, migrate, and partialize logic |
| `hooks/useMusicPlayer.ts` | YouTube IFrame API lifecycle and the play, pause, and song switch flow                             |
| `data/default-songs.ts`   | Recommended default song list shown to new users                                                   |
| `utils/conversion.ts`     | `getVideoId` parses a YouTube URL down to its `v=` id                                              |
| `utils/playback.ts`       | `playVideo` and `pauseVideo` wrappers around the player ref                                        |
| `contexts/Context.ts`     | Player refs shared across the player components                                                    |
| `components/`             | Player UI: MusicSwitcher, PlayButton, PauseButton, Volume Controls                                 |
| `components/Index.tsx`    | Sidebar, floating, or hidden placement for the shared player                                       |

## Conventions

- Default songs live in `data/default-songs.ts`. The store merge appends any missing defaults on restore, so adding a default extends existing users playlists instead of replacing them.
- Only custom songs (`isCustom`) can be removed. `setChosenSongId` throws when the id is not in the song list.
- The store persists under `music-player-storage` at version 11. `partialize` drops `musicPaused` and `showVolumeSlider` so playback always starts paused and the slider starts closed.
- Custom songs are added from a YouTube URL. `getVideoId` extracts the `v=` id and duplicates are ignored.
- `AppShell` selects sidebar, floating, or hidden placement. In sidebar placement, the compact player stays on the fixed rail and its full card opens whenever the sidebar expands (on sidebar hover or keyboard focus), expanding to fill the sidebar without stopping playback. It no longer waits for the play button itself to be hovered. The details reveal with clipped width, opacity, and visibility transitions timed to the 500ms box growth, so controls never paint outside the player or the sidebar mid animation, and the detail wrappers become overflow visible only once the box is nearly full width so the volume and song popovers are not clipped at rest.
- In sidebar placement, the compact Play/Pause control stays centered on the rail; when expanded, it moves into the controls row on the right side of the full card.
- Keep the full current track title available on hover when the visible label is truncated.
- Align the music dropdown toward the screen center in sidebar placement and to the right in floating placement so its options remain on screen.
- Keep the song list vertically scrollable and non-wrapping so every playlist entry stays accessible.
- The floating player shell and the sidebar shell below the `md` breakpoint let pointer events pass through outside their controls. Keep interactive controls opted back in, and desktop sidebar event handling enabled.

## Gotchas

- Autoplay policy: the browser only allows `playVideo()` inside a user gesture. PlayButton and Option call `loadVideoById` or `cueVideoById` in the click handler, so the effect must not call `playVideo()` directly. Playback after a cue is driven by `shouldPlayAfterCueRef` when the CUED state arrives, and `playOnReadyRef` covers a Play click made before the API finished loading.
- `playerInstanceRef` stays null until the YouTube `onReady` callback publishes the instance, so no consumer can call facade methods before they exist. The `playerApiReady` state re-runs the unified effect once the ref is set, applying any play, pause, or song intent that arrived while the player was still loading.
- `isControllingPlayerRef` guards `onStateChange` so the player's own calls do not feed back into the store and flicker the play and pause button. It resets only on a stable state (PLAYING or ENDED), never on a transient PAUSED.
- The merge dedupes songs by id, drops default songs no longer in the list (keeping custom ones), and appends new defaults on every restore, so duplicates and stale defaults cannot accumulate. Migrations cover stored versions below 4, 5, 7, and 8.
- The floating player sits at `z-30`, below the mobile navigation drawers at `z-40` and their backdrop at `z-35`.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._
