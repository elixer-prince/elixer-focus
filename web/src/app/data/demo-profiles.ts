export type PresenceStatus =
  | "focusing"
  | "online"
  | "idle"
  | "offline"
  | "invisible";

export type DemoProfile = {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  presence: PresenceStatus;
};

export const demoProfiles = [
  {
    username: "alice",
    displayName: "Alice",
    bio: "I like turning ambitious ideas into small, focused steps.",
    avatarUrl: "https://picsum.photos/seed/elixer-alice/128/128",
    presence: "focusing",
  },
  {
    username: "bob",
    displayName: "Bob",
    bio: "Building tools that make everyday work feel a little lighter.",
    avatarUrl: "https://picsum.photos/seed/elixer-bob/128/128",
    presence: "offline",
  },
  {
    username: "carol",
    displayName: "Carol",
    bio: "Learning something new, one study session at a time.",
    avatarUrl: "https://picsum.photos/seed/elixer-carol/128/128",
    presence: "focusing",
  },
  {
    username: "dana",
    displayName: "Dana",
    bio: "Finding calm and momentum in creative routines.",
    avatarUrl: "https://picsum.photos/seed/elixer-dana/128/128",
    presence: "offline",
  },
] as const satisfies readonly DemoProfile[];

export type DemoProfileUsername = (typeof demoProfiles)[number]["username"];

const demoProfilesByUsername = new Map<string, DemoProfile>(
  demoProfiles.map((profile) => [profile.username, profile] as const),
);

export const getDemoProfile = (username: string | undefined) =>
  username ? demoProfilesByUsername.get(username.toLowerCase()) : undefined;

export const getDemoProfileByKey = (
  username: DemoProfileUsername,
): DemoProfile => {
  const profile = demoProfilesByUsername.get(username);
  if (!profile) throw new Error(`Missing demo profile for "${username}".`);
  return profile;
};
