# 0025. Spotify provider switching

**Date**: 2026-12-15
**Status**: In Progress

## Summary

Keep the existing YouTube player and add Spotify as a second source. Use Spotify’s browser playback SDK with the Web API and PKCE login, because you want the same controls and progress for both providers. The first release is a noncommercial alpha for at most five Spotify accounts.

## Context

> ⚠️ Premise note: Spotify’s Web Playback SDK cannot be used in a commercial streaming integration without prior written approval. You chose a noncommercial alpha for up to five Spotify users; any broader or paid use remains blocked until Spotify grants approval and the required access tier is available.

The web player currently uses one YouTube IFrame player. Its Zustand store persists under `music-player-storage` in local storage and contains the YouTube song list, selected song ID, and shared volume. Playback pause state and the volume slider visibility are transient. The store source is at version 11, while the feature context file still says version 10. Users can add YouTube links from the Music options dropdown, and the player is used in floating and sidebar placements.

Scope item 6 is in progress. It asks to keep YouTube playback, add Spotify through its API, and let users switch sources. The player and its saved links are currently local to the browser. The Expo app is not part of this feature and will be designed after the web app is complete.

Spotify requires a Premium account to create the developer app and a Premium account for each person who streams through the Web Playback SDK. The Personal access tier limits the alpha to five authorized users. Spotify also restricts commercial streaming integrations without prior written approval. These limits shape who can use the first release and where it may be deployed.

## Requirements

**User stories**:

* As a web app visitor, I want to connect my Spotify account and add track or public playlist links so I can play Spotify in the focus player.
* As a user, I want separate YouTube and Spotify lists and a clear source switch so I can choose what plays without losing either list.
* As a user, I want the player to explain connection or playback problems and let me recover without losing saved links.

**Acceptance criteria** (the contract, each criterion is IDed and independently checkable):

* **AC-1**: Upgrading `music-player-storage` from version 11 to version 12 preserves the existing YouTube songs, selected YouTube song, and volume. Existing and new stores use YouTube as the initial source, an empty `spotifyItems` list, and a null `chosenSpotifyItemId`. The store continues to omit `musicPaused` and `showVolumeSlider` from persistence. YouTube default merging and custom song behavior remain unchanged.
* **AC-2**: The existing Music options dropdown lets the user select YouTube or Spotify and shows only the active provider’s list. The active source and one selected item per provider persist locally. Switching sources pauses the current provider and leaves the destination paused. Switching never starts audio. The volume setting is shared by both providers.
* **AC-3**: Spotify connection is an explicit action in the Music options dropdown. Selecting Spotify does not start an OAuth redirect. The browser uses Authorization Code with PKCE, validates the returned `state`, and uses the exact registered callback URL. It does not require an Elixer Focus account or send a client secret to the browser. If `VITE_SPOTIFY_CLIENT_ID` is missing, Spotify is disabled with a setup notice while YouTube remains usable. The first release is limited to a noncommercial alpha with a Premium developer app owner and no more than five allowlisted Spotify users; each user who streams must have Premium.
* **AC-4**: The Spotify add field accepts only standard HTTPS `open.spotify.com` track and playlist share URLs. It ignores tracking query parameters and rejects other hosts, unsupported item types, app URIs, and short links. Only public playlists are supported. A valid link is resolved through Spotify’s Web API and saved with its normalized Spotify URI, item kind, title, and track artist when applicable. Playlist entries have no artist. A duplicate URI is not added and shows the existing duplicate feedback. A malformed, private, unavailable, or unresolvable item is not saved; the input remains available for correction or retry.
* **AC-5**: Spotify tracks play by track URI and Spotify playlists play as their full playlist context. Spotify playback uses the in page Web Playback SDK device. The existing play, pause, volume, and progress controls work for Spotify. Before live SDK state is available, the compact player shows the selected item title and artist when present; afterward it shows the current Spotify track title and artist, including while a playlist plays. The provider list shows track title and artist, or the playlist title for playlist entries. Playlist playback does not change Spotify’s shuffle or repeat settings.
* **AC-6**: Adding the first Spotify item selects it if no Spotify item is selected. Adding later items does not change selection. Selecting another item starts it only if Spotify was already playing; otherwise it stays paused. Removing the selected Spotify item selects the first remaining item, or clears selection when the list is empty, and leaves playback paused.
* **AC-7**: The access token stays in memory and the refresh token is stored under a dedicated local storage key, separate from `music-player-storage` and the Elixer Focus token. Refresh is attempted when needed. A definitive authorization failure such as a revoked token clears local Spotify authorization; a temporary network or rate limit failure retains the refresh token and offers retry. Disconnect stops Spotify, clears local tokens, keeps Spotify links and the Spotify source selected, and explains that the user may also revoke the grant in Spotify account settings. No Spotify token, authorization code, or PKCE verifier is logged.
* **AC-8**: If authorization is cancelled or invalid, a token is revoked, the account is not Premium or allowlisted, the SDK is unavailable, or a request fails, Spotify remains selected and paused with an actionable message. The user can reconnect or switch to YouTube manually. A Spotify API `401` triggers one token refresh and one retry of the failed request. A failed metadata lookup does not save a partial item. Rate limits respect Spotify’s `Retry-After` response, retain valid refresh tokens, and do not cause repeated request loops.
* **AC-9**: The tab with the latest user playback action owns the Spotify SDK and broadcasts the active source, selected item, volume, play state, and current track. Other Elixer Focus tabs mirror that state and do not issue playback commands until the user acts in that tab, which transfers ownership. This does not synchronize playback from Spotify’s mobile or desktop apps. If cross tab browser coordination APIs are unavailable, Spotify playback is limited to one app tab.
* **AC-10**: Spotify is supported in desktop and mobile web browsers where the SDK is supported. Mobile Safari playback requires a user initiated action after playback transfer. Provider selection, link input, and connect or disconnect actions have accessible labels; errors are announced and linked to the relevant control. The Expo app, in app search, Spotify library browsing, albums, private playlists, account sync, and commercial use without Spotify’s written approval are outside this release.

## Options considered

### Option 1: Web Playback SDK and Web API

Use Spotify’s official browser SDK as the in page playback device, direct Web API calls to resolve links and start tracks or playlist contexts, and browser PKCE for user authorization. This supports the shared controls you requested. (basis: Spotify Web Playback SDK documentation, Spotify Web API references, and your confirmed control requirements)

**Pros**:

* Supports in page playback state, track details, volume, and progress.
* Supports a track URI or full playlist context through the Web API.
* PKCE does not require a client secret in the browser.

**Cons**:

* Every streaming user and the developer app owner need Premium, and the Personal tier permits only five authorized users.
* Commercial streaming use requires prior written approval from Spotify.
* Token refresh, SDK readiness, browser policies, and cross tab coordination add client complexity.

### Option 2: Spotify Embed API

Use Spotify’s official iframe embed for each linked item and let Spotify render its own player controls. It is simpler to integrate, but it cannot drive the existing shared volume control. (basis: Spotify Web Embeds documentation and the existing shared volume requirement)

**Pros**:

* Spotify owns the embedded playback interface and much of its lifecycle.
* It avoids implementing a browser playback device and custom token refresh for playback.

**Cons**:

* The app cannot apply the existing volume slider to the Spotify player.
* Its player interface does not match the compact YouTube controls.
* It does not meet the selected shared control requirement.

### Option 3: Spotify Connect control

Use the Spotify Web API to control another Spotify device, such as the desktop or mobile app. Playback would happen outside the focus player. (basis: Spotify Web API playback reference and the in page playback requirement)

**Pros**:

* Uses Spotify’s device model and can hand playback to a user’s existing device.
* Avoids rendering Spotify audio inside the focus page.

**Cons**:

* It does not provide in page playback or the requested shared progress and volume controls.
* It depends on another Spotify device being available and active.

## Decision

**Chosen option**: Option 1: Web Playback SDK and Web API

Use Spotify’s official Web Playback SDK with direct typed `fetch` calls for the small Web API surface. Use Authorization Code with PKCE in the React app, keep the access token in memory and a dedicated refresh token in local storage, and leave the existing YouTube provider intact. (basis: Spotify Web Playback SDK documentation, Spotify’s PKCE guide, and the existing React and Zustand player)

## Rationale

The core requirement is to play both sources in the existing focus player with the same volume and progress controls. The Spotify embed does not expose the shared volume behavior, while Connect control plays on a different device. The Web Playback SDK is the only considered path that meets the in page control requirement. (basis: Spotify Web Playback SDK documentation and Spotify Web API playback reference)

The API surface is only link metadata, playback start, and OAuth token exchange. Native `fetch` keeps the dependency set small and lets the token manager match the storage boundary you chose instead of accepting a library’s default cache. PKCE keeps a client secret out of the web bundle. (basis: Spotify’s PKCE guide, the selected token policy, and the project’s existing browser stack)

The cost is explicit: Premium is required, the alpha is limited to five authorized Spotify users, and the SDK cannot be used commercially without written approval. The first release therefore stays noncommercial and local; broader use requires a separate Spotify approval decision. (basis: Spotify Web Playback SDK legal guidance and Spotify developer access tiers)

## Feature design

**Data model sketch**:

| Record | Fields and rules |
| --- | --- |
| `MusicPlayerState` in `music-player-storage` | Persisted version 12. Keep `songs`, `chosenSongId`, and shared `volume`. Add `activeProvider: "youtube" | "spotify"`, defaulting to `youtube`; `spotifyItems: SpotifyItem[]`, defaulting to `[]`; and `chosenSpotifyItemId: string | null`, defaulting to `null`. Continue omitting `musicPaused` and `showVolumeSlider`. |
| `SpotifyItem` nested in `MusicPlayerState` | `uri: string` required; `kind: "track" | "playlist"` required; `title: string` required; `artist: string | null`, populated for tracks and null for playlists. No artwork, account ID, or timestamps are stored. |
| Spotify authorization | Not part of `MusicPlayerState`. Keep the access token in memory and the refresh token under a dedicated local storage key. Keep the one time PKCE verifier and OAuth state in session storage until the callback is processed. |

`MusicPlayerState` contains zero or more Spotify items. `chosenSpotifyItemId` is an optional reference to one item in that list. Each provider has its own selected item. Spotify URI is unique within `spotifyItems`; the first item is selected when there is no selection. Removing the selected item selects the first remaining item or null. There is no database foreign key because the data stays in one local persisted object.

The Spotify URI is derived from the accepted URL path and its item kind. Multiple track artists are joined in Spotify response order with a comma and space. Playlist links remain one list entry; automatic playlist grouping is future work.

**State transitions**:

| Event | State change |
| --- | --- |
| Client ID missing | Spotify source is disabled with a setup notice; YouTube remains available. |
| Spotify selected while disconnected | Persist Spotify as the source, pause the current provider, and show Connect Spotify. Do not redirect automatically. |
| User starts connection | Generate PKCE verifier, challenge, and state; redirect to Spotify; validate state on return; exchange the code; initialize the SDK only after authorization succeeds. |
| SDK device ready | Keep playback paused until the user presses Play. The SDK `ready` event supplies the device ID. |
| User presses Play | Start the selected track URI or playlist context on the SDK device. If a Spotify API call returns `401`, refresh once and retry that call once. Set playing state only from the SDK playback event. |
| User selects an item | If Spotify was playing, start the new item. If Spotify was paused, only change selection. |
| User switches providers | Pause the old provider, persist the new source, and keep the destination paused with its prior selection. |
| Disconnect or authorization failure | Stop Spotify and keep the source selected but paused. Clear tokens on explicit disconnect or definitive token rejection; retain them and offer retry for temporary network or rate limit failures. Preserve all saved Spotify links and show a connect or recovery action. |
| User acts in another app tab | That tab takes SDK ownership and broadcasts the active source, selected item, volume, play state, and current track. Other tabs mirror the latest snapshot and send no playback commands unless the user acts there. Do not mirror Spotify mobile or desktop activity. |

**API surface**:

All Spotify requests are made directly by the web app. This feature adds no Laravel endpoint, server side client secret, database table, or account sync.

| Endpoint or interface | Method | Key inputs | Key outputs | Auth | Key errors |
| --- | --- | --- | --- | --- | --- |
| `https://accounts.spotify.com/authorize` | GET redirect | `client_id`, exact `redirect_uri`, `response_type=code`, scopes `streaming user-modify-playback-state`, `code_challenge_method=S256`, `code_challenge`, random `state` | Callback query has `code` and `state`, or an authorization error and `state` | User consent; no Elixer Focus login | `access_denied`, callback mismatch, invalid or missing state |
| `https://accounts.spotify.com/api/token` | POST form | Authorization code, `client_id`, exact `redirect_uri`, `code_verifier`; refresh uses `grant_type=refresh_token` and the stored refresh token | Access token, expiry, granted scopes, and initial refresh token; refresh may omit a replacement refresh token | PKCE client ID | `invalid_grant`, network error, malformed response |
| `https://api.spotify.com/v1/tracks/{id}` | GET | Track ID parsed from an accepted share URL | Track name and artist names | Bearer access token | `401`, `404`, `429`, network or server error |
| `https://api.spotify.com/v1/playlists/{id}?fields=name,uri` | GET | Public playlist ID parsed from an accepted share URL; request only `name` and `uri` | Playlist name and Spotify URI | Bearer access token | `401`, inaccessible or private playlist, `429`, network or server error |
| `https://api.spotify.com/v1/me/player/play?device_id={deviceId}` | PUT | SDK device ID; track body uses `uris`, playlist body uses `context_uri` | `204` on success | `user-modify-playback-state` | `401`, `403` for account or access restriction, `404` for unavailable device or item, `429`, network or server error |
| Spotify Web Playback SDK | Browser script and methods | `getOAuthToken` callback, SDK `ready` device ID, user initiated actions | `player_state_changed` state with current track, artists, position, duration, and pause status; `setVolume`, `pause`, and `resume` control the local player | `streaming` plus a Premium Spotify account | `initialization_error`, `authentication_error`, `account_error`, `playback_error`, `not_ready` |

**Value sourcing**:

| Action | Value produced or displayed | Source |
| --- | --- | --- |
| Choose provider | Active provider and active list | Persisted `MusicPlayerState.activeProvider` and its provider list |
| Add Spotify link | Item kind and Spotify ID | Parsed path from an HTTPS `open.spotify.com` track or playlist URL; query parameters are ignored |
| Save Spotify item | Normalized URI and kind | Item kind and ID parsed from the accepted URL |
| Label a track | Title and artist | `name` and `artists[].name` from `GET /v1/tracks/{id}`; join artist names in response order |
| Label a playlist | Playlist title and URI | `name` and `uri` from `GET /v1/playlists/{id}`; artist is null |
| Start Spotify playback | Device ID and selected content | Device ID from SDK `ready`; URI and kind from `chosenSpotifyItemId` and `spotifyItems` |
| Show now playing | Selected item title and artist when present before playback state is ready; current track title and artist afterward | `SpotifyItem` fields until SDK `player_state_changed` supplies current track metadata |
| Show progress | Position and duration | SDK current playback state |
| Apply volume | SDK volume from the shared 0 to 100 setting | Persisted `MusicPlayerState.volume`, converted to the SDK’s 0 to 1 range |
| Show connection state | Connected, connecting, or recovery message | Dedicated token storage plus SDK readiness and error events |
| Configure OAuth | Client ID and callback URL | `VITE_SPOTIFY_CLIENT_ID` and `window.location.origin` plus the fixed `/spotify/callback` route; register each exact URI in Spotify Dashboard |
| Reflect another app tab | Active playback and current track | Same origin BroadcastChannel messages; no Spotify profile or external device read permission |

**Key invariants**:

* YouTube remains unchanged and is the default source for existing and new users.
* Only the active provider can play. Source switching pauses playback and never auto starts the destination.
* Spotify items are public track or playlist links only. The normalized Spotify URI is unique within the Spotify list.
* A selected Spotify item must exist in `spotifyItems`. A playlist is one saved entry and plays as a playlist context.
* Starting a playlist context does not change Spotify’s current shuffle or repeat settings; the app adds no shuffle or repeat controls.
* The Spotify list and OAuth tokens remain local to the browser. Disconnect removes local tokens but not saved links.
* Spotify playback is enabled only for the noncommercial alpha and Spotify’s five user Personal tier. No commercial use or broader audience rollout occurs without the required Spotify approval and access.
* Do not download or alter Spotify audio, expose a client secret, request profile or private library scopes, or log authorization values.

**Security model**:

Any visitor may connect their own Spotify account. Elixer Focus sign in is not required. Spotify authorization is separate from the app account and grants only `streaming` and `user-modify-playback-state`; public playlist and track metadata are read only. Private playlist, profile, email, and library scopes are not requested.

Use Authorization Code with PKCE and `S256`. Generate a cryptographically random verifier and `state`, store them in session storage for the redirect, validate and clear them on callback, and never put them in logs. The public client ID is not a secret. Do not include a Spotify client secret in the Vite bundle.

Keep the short lived access token in memory and the refresh token in a dedicated local storage key. When refresh returns a replacement refresh token, replace the stored value; if it omits one, keep the current value. Serialize refresh and playback ownership across tabs where Web Locks are available. Broadcast the current owner and playback snapshot through BroadcastChannel; a user action in a follower tab transfers ownership. Use the existing one tab fallback when coordination APIs are unavailable. Clear local authorization only when Spotify definitively rejects the refresh token; retain it and offer retry for temporary network or rate limit failures. Local storage is readable by same origin JavaScript, so the accepted refresh token policy retains an XSS exposure risk; the token must remain separate from the general music store and app account token.

Disconnect pauses the SDK, clears local tokens, keeps saved links and the Spotify source selected, and explains how to revoke the app from Spotify account settings. The Web Playback SDK is limited to a noncommercial alpha. Before commercial or wider public use, obtain written approval and the needed Spotify access tier.

**Configuration required**:

* `VITE_SPOTIFY_CLIENT_ID`: public Client ID from a Spotify Developer app owned by a Premium account. Set it in each web build environment; never set a client secret in Vite.
* Register the exact callback URI in Spotify Dashboard for each environment. Local development uses `http://127.0.0.1:5173/spotify/callback`; production uses the HTTPS web origin followed by `/spotify/callback`.
* Add no Spotify dependency package. Load the official Web Playback SDK script only when Spotify is configured and selected. Use native `fetch` for the Web API requests.

**Critical test scenarios** (each maps to an acceptance criterion in ## Requirements):

* Existing version 11 data retains all YouTube songs, selected song, and volume after migration; new Spotify fields have the agreed defaults, verifies **AC-1**.
* Source selection shows only the matching list, preserves both selections, and pauses on provider switch, verifies **AC-2**.
* PKCE connection validates state, handles user denial, uses only the requested scopes, and disables Spotify when the client ID is absent, verifies **AC-3**.
* Track and public playlist URLs resolve to the right metadata; invalid, private, duplicate, and unavailable links are not saved, verifies **AC-4**.
* A Spotify track and a full playlist play through a mocked SDK device; volume, progress, current track title, and artist update from SDK state, verifies **AC-5**.
* Item selection preserves play state and selected item removal repairs the reference without starting playback, verifies **AC-6**.
* Refresh responses replace the stored refresh token only when a new one is returned; a temporary network or rate limit failure retains the existing token, while a definitive rejection clears it. A Spotify API `401` causes one refresh and one retry. Disconnect preserves links and leaves Spotify paused, verifies **AC-7** and **AC-8**.
* Non Premium and non allowlisted accounts, SDK errors, `403`, `404`, `429`, and network failures show recovery messages and do not switch providers automatically, verifies **AC-8**.
* Two same origin app tabs reflect the latest owner’s source, selection, volume, playback state, and current track; an action in a follower tab takes ownership. Unavailable coordination APIs enforce the one tab fallback, verifies **AC-9**.
* Desktop and mobile web playback use a user action; mobile Safari does not auto start after transfer. Provider and link controls have accessible names and errors are announced. Native Expo routes remain unchanged, verifies **AC-10**.

## Build plan

The project uses the Skateboard approach, so the first slice should be a thin, usable whole rather than a provider framework with no playable path.

1. Add the version 12 local store model and a source selector, preserving YouTube data and default behavior. Include Spotify’s disabled state when configuration is absent. This prepares the target model and source switch without replacing the working provider, satisfies **AC-1**, **AC-2**, and **AC-3**.
2. Ship the first end to end Spotify track path: PKCE connection and callback, dedicated token service, official SDK device, track link metadata lookup, play and pause, shared volume, progress, and manual source switching. Keep YouTube working throughout, satisfies **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-7**, and **AC-8**.
3. Add playlist links as one saved item with full context playback, current track and artist display, item selection, duplicate handling, and selected item removal, satisfies **AC-4**, **AC-5**, and **AC-6**.
4. Add refresh and disconnect recovery, same origin cross tab coordination, mobile browser activation behavior, and focused store, auth, API, and player tests. Document the alpha client ID and redirect setup, satisfies **AC-3**, **AC-7**, **AC-8**, **AC-9**, and **AC-10**.

## Consequences

**Positive**:

* Users keep the YouTube player they already use and gain Spotify in the same control surface.
* Spotify links, provider choice, and item selection work locally without a new server, database, or account sync contract.
* PKCE and minimal scopes avoid a browser client secret and unnecessary access to Spotify profile or library data.

**Negative / tradeoffs**:

* Spotify requires Premium for the developer app owner and every streaming user. The Personal tier limits the alpha to five authorized users.
* Commercial use is blocked without prior written approval. The selected SDK path is not a general public product solution.
* Browser local storage exposes the refresh token to same origin JavaScript, and mobile Safari requires extra user interaction.
* The implementation must own token refresh, cross tab behavior, and Spotify SDK failure states in the web client.

**Neutral**:

* The local player store changes from version 11 to 12. No backend migration or API response envelope change is needed.
* Spotify links and credentials remain browser local and are not included in account data sync.
* The Expo app remains unchanged until the web player is complete and mobile music is designed separately.

## Follow-up

* [ ] Before any commercial or broader public rollout, obtain Spotify’s prior written approval and the required Business tier access; the five user Personal tier is only for the noncommercial alpha.
* [ ] When music grouping is implemented, turn Spotify playlist links into groups using the playlist title as the group title.
* [ ] Design Spotify support for the Expo app only after the web app is complete.
* [ ] Align `web/src/features/music-player/AGENTS.md` with `store.ts`; the context file says version 10 while the store is currently version 11.

## References

**Project sources** (verifiable, in this repo):

* `AGENTS.md`, web stack, local persistence, API client, and Spotify feature context
* `docs/scope/web/scope.md`, feature 6 Music player
* `web/src/features/music-player/AGENTS.md`, current YouTube behavior and player conventions
* `web/src/features/music-player/stores/store.ts`, persisted version 11 and migration behavior
* `web/src/features/music-player/hooks/useMusicPlayer.ts`, YouTube player lifecycle, controls, and user gesture handling
* `web/src/features/music-player/components/MusicSwitcher/OptionsContainer.tsx`, link validation and list behavior

**Practices & standards**:

* OAuth 2.0 Authorization Code with PKCE for browser clients
* Least privilege for OAuth scopes
* Same origin cross tab coordination using BroadcastChannel and Web Locks

**Links** (web verified only):

* Spotify Web Playback SDK and legal guidance: https://developer.spotify.com/documentation/web-playback-sdk
* Spotify Authorization Code with PKCE: https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow
* Spotify Web API scopes: https://developer.spotify.com/documentation/web-api/concepts/scopes
* Spotify app creation and redirect URI configuration: https://developer.spotify.com/documentation/web-api/concepts/apps
* Spotify Get Track: https://developer.spotify.com/documentation/web-api/reference/get-track
* Spotify Get Playlist: https://developer.spotify.com/documentation/web-api/reference/get-playlist
* Spotify Start a User’s Playback: https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback
* Spotify developer access tiers: https://developer.spotify.com