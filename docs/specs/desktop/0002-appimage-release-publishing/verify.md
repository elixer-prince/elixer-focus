# Verify: AppImage release publishing · spec 0002 · updated 2026-12-20

_Steps derived from spec 0002 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

_Completion recorded from the user's manual verification report on 2026-12-20; not rerun in this session._

## UI / manual

- [x] On `main`, trigger a release worthy change and confirm the AppImage version matches the stable version resolved by `semantic-release`, then confirm the asset is attached to the GitHub release with the matching `v<version>` tag. → AC-1, AC-2, AC-3
- [x] On `alpha` and `beta`, trigger release worthy changes and confirm each AppImage keeps the exact prerelease label and number resolved by `semantic-release`, then confirm each asset is attached to its matching release tag. → AC-1, AC-2, AC-3
- [x] Push a change that does not result in a semantic release and confirm the preparation script does not run and no AppImage or GitHub release is created. → AC-1, AC-4
- [x] In a controlled run, make the AppImage preparation fail and confirm the release job fails before the GitHub publish step creates a release. → AC-4

## Commands

- [x] `VITE_BASE_API_URL=https://api.example.com node desktop/scripts/require-api-url.mjs` → exits successfully for an HTTPS origin without a path. → AC-5
- [x] `VITE_BASE_API_URL=https://api.example.com/api node desktop/scripts/require-api-url.mjs` → exits unsuccessfully because the URL has a path. → AC-5
- [x] `env -u VITE_BASE_API_URL node desktop/scripts/require-api-url.mjs` → exits unsuccessfully when the required variable is missing. → AC-5

## Acceptance-criteria coverage

- AC-1 is covered by the stable and prerelease release checks and the no release check.
- AC-2 is covered by the exact stable and prerelease version checks.
- AC-3 is covered by checking the AppImage asset on the matching GitHub release tag.
- AC-4 is covered by the no release check and the failed preparation check.
- AC-5 is covered by the valid, invalid, and missing API URL commands.