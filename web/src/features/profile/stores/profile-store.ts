import { createPersistOptions, persist } from "@/stores/persist-config";
import { create } from "zustand";

type ProfileState = {
  displayName: string;
  bio: string;
  createdAt: number;
  updatedAt: number;
};

type ProfileActions = {
  updateProfile: (displayName: string, bio: string) => void;
};

type ProfileStore = ProfileState & ProfileActions;

export const DEFAULT_PROFILE_NAME = "Focus User";

export const useProfileStore = create<ProfileStore>()(
  persist(
    (set) => ({
      displayName: DEFAULT_PROFILE_NAME,
      bio: "",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      updateProfile: (displayName, bio) =>
        set({
          displayName: displayName.trim() || DEFAULT_PROFILE_NAME,
          bio,
          updatedAt: Date.now(),
        }),
    }),
    createPersistOptions<ProfileStore>({
      name: "profile-storage",
      version: 2,
      migrate: (state) => {
        const persisted = state as Partial<ProfileStore>;
        const now = Date.now();
        return {
          ...persisted,
          displayName: persisted.displayName ?? DEFAULT_PROFILE_NAME,
          bio: persisted.bio ?? "",
          createdAt: persisted.createdAt ?? now,
          updatedAt: persisted.updatedAt ?? now,
        } as ProfileStore;
      },
    }),
  ),
);

export const useProfileDisplayName = () =>
  useProfileStore((state) => state.displayName);

export const useProfileBio = () => useProfileStore((state) => state.bio);

export const useUpdateProfile = () =>
  useProfileStore((state) => state.updateProfile);
