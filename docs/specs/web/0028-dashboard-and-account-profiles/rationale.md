# Rationale: Dashboard and account profiles · spec 0028

## Context

The current personal Profile combines identity, real productivity summaries, placeholder character bars, recent activity, badges, and theme display. Its identity is stored locally, while the separate `/u/:username/profile` page is backed only by demo data. The product direction is a gamified life app, but future real-life measures such as energy and strength need data and formulas that are not designed yet. The MVP therefore needs a useful current overview and goal-persona concept without representing unvalidated calculations as fact.

## Options considered

### Dashboard character model

#### Option 1: Keep fixed character bars

Retain the existing Focus, Discipline, and Creativity placeholders as the current character model.

**Pros**:

- Preserves the existing visual section with little change.
- Gives the page a familiar gamified appearance.

**Cons**:

- The bars imply measured traits despite having no relationship to a user's real life or activity.
- They do not represent the user's desired future persona.

#### Option 2: Current evidence plus a goal persona

Use tracked app activity as factual current evidence and let the user author a qualitative description of the person they want to become.

**Pros**:

- Provides a meaningful interim character overview without inventing measurement formulas.
- Keeps aspirations separate from recorded actions and can evolve when real-life measures are designed.

**Cons**:

- Activity records do not describe the user's entire life or prove a personality trait.
- The first version does not calculate progress toward an aspirational trait.

### Account profile storage

#### Option 1: Add public fields to the account record

Store username, display name, and bio beside authentication and account fields.

**Pros**:

- Uses one record for account identity and public identity.
- Avoids a separate relation and profile lifecycle.

**Cons**:

- Public-profile reads must carefully exclude authentication and private account fields.
- Account and public profile concerns remain coupled.

#### Option 2: Use a one-to-one profile record

Keep public identity fields in a profile record owned by the account.

**Pros**:

- Separates public identity from authentication data at the data-model and API boundaries.
- Gives the public-profile endpoint a narrow, explicit data source.

**Cons**:

- Adds a relation, uniqueness constraints, and profile setup behavior.

### Owner profile URL

#### Option 1: Redirect the owner to the editor

When an owner opens their `/u/:username/profile` URL, redirect them to `/my/profile`.

**Pros**:

- Avoids maintaining a separate owner-preview state.
- Takes the owner directly to the editable page.

**Cons**:

- The owner cannot see the same read-only representation other signed-in viewers see.
- It makes it harder to check how public identity fields appear.

#### Option 2: Keep a read-only owner preview

Render the same identity-only profile for everyone, with an owner-only link to `/my/profile`.

**Pros**:

- Gives owners an accurate preview of their public identity.
- Keeps editing and viewing as distinct experiences.

**Cons**:

- Requires the resolver to identify ownership without returning private account data.

## Rationale

Choose current activity evidence plus a user-authored qualitative goal persona. The app can show exactly what it has recorded—focus sessions, completed tasks, recent activity, and distraction reasons—without claiming those records are a complete or objective account of the user's character. A persona written by the user captures the desired direction while leaving energy, sleep, nutrition, habits, strength, global benchmarks, records, and lifespan estimates for later work when their inputs and calculations are designed.

Choose a separate one-to-one profile record to keep public identity fields structurally distinct from authentication data. A dedicated public DTO further limits exposure. The read-only owner preview supports reviewing the public representation while keeping edits on `/my/profile`. Existing demo handles remain reserved and resolved through their current catalog so the transition does not change demo identities or permit ambiguous cross-user fallback.

Finally, `/settings` redirects to the existing Themes page. It avoids adding an unrequested Settings overview and prevents the newly account-backed Profile editor from becoming the Settings empty-path fallback.