# Verify: Feed polish · updated 2026-12-23

## Feed route

- [ ] Open `/` and confirm the existing Feed route, focus widget data, stories, and right rail still render.
- [ ] Check the stories strip at desktop width. Confirm avatars are roughly 64 to 72px, the gradient ring has a visible spacer gap, and horizontal scrolling fades at both edges.
- [ ] Resize to a narrow viewport and confirm the stories strip scrolls without page overflow.

## Post cards

- [ ] Confirm the `focus` card keeps the structured author header, focus update label, text, optional media, and action bar.
- [ ] Render a `media` card and confirm it uses a 4 by 5 portrait frame, cover cropping by default, a top left author and audio overlay when supplied, and a bottom gradient scrim.
- [ ] Render a `reel` card and confirm it uses a 3 by 4 portrait frame with the same media overlay and scrim behavior.
- [ ] Render a wide illustration with `fitMode="contain"` and confirm the full illustration remains visible without awkward cropping.
- [ ] Confirm like, comment, share, and bookmark controls stay aligned to the media column width.
- [ ] Confirm the feed column and right rail have tighter spacing at desktop width.
