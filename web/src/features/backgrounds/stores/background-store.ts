import { create } from "zustand";
import { persist } from "zustand/middleware";

import { createPersistOptions, simpleMigrate } from "@/stores/persist-config";

export type BackgroundAsset = {
  id: string;
  title: string;
  mediaType: "image" | "video";
  contentType: string;
  sizeBytes: number;
  createdAt: number;
  updatedAt: number;
};

export type BackgroundStore = {
  assets: BackgroundAsset[];
  activeBackgroundId: string | null;
  createdAt: number;
  updatedAt: number;
  backgroundSyncInitialized: boolean;
  previewBackgroundId: string | null;
  assetErrorId: string | null;
  assetError: string | null;
  addAsset: (asset: BackgroundAsset) => void;
  updateTitle: (id: string, title: string) => void;
  removeAsset: (id: string) => void;
  setActiveBackground: (id: string | null) => void;
  setPreviewBackground: (id: string | null) => void;
  setAssetError: (id: string, message: string) => void;
  clearAssetError: () => void;
  markInitialSyncComplete: () => void;
  reset: () => void;
};

const initialState = {
  assets: [] as BackgroundAsset[],
  activeBackgroundId: null as string | null,
  createdAt: 0,
  updatedAt: 0,
  backgroundSyncInitialized: false,
  previewBackgroundId: null as string | null,
  assetErrorId: null as string | null,
  assetError: null as string | null,
};

export const useBackgroundStore = create<BackgroundStore>()(
  persist(
    (set) => ({
      ...initialState,
      addAsset: (asset) =>
        set((state) => ({
          assets: [
            asset,
            ...state.assets.filter((item) => item.id !== asset.id),
          ].sort((a, b) => b.createdAt - a.createdAt),
        })),
      updateTitle: (id, title) =>
        set((state) => ({
          assets: state.assets.map((asset) =>
            asset.id === id
              ? { ...asset, title, updatedAt: Date.now() }
              : asset,
          ),
        })),
      removeAsset: (id) =>
        set((state) => ({
          assets: state.assets.filter((asset) => asset.id !== id),
          activeBackgroundId:
            state.activeBackgroundId === id ? null : state.activeBackgroundId,
          previewBackgroundId:
            state.previewBackgroundId === id ? null : state.previewBackgroundId,
        })),
      setActiveBackground: (id) =>
        set((state) => {
          const now = Date.now();
          return {
            activeBackgroundId: id,
            createdAt: state.createdAt || now,
            updatedAt: now,
          };
        }),
      setPreviewBackground: (id) => set({ previewBackgroundId: id }),
      setAssetError: (id, message) =>
        set({ assetErrorId: id, assetError: message }),
      clearAssetError: () => set({ assetErrorId: null, assetError: null }),
      markInitialSyncComplete: () => set({ backgroundSyncInitialized: true }),
      reset: () => set({ ...initialState }),
    }),
    createPersistOptions<BackgroundStore>({
      name: "background-storage",
      version: 1,
      migrate: simpleMigrate<BackgroundStore>,
      partialize: (state) => ({
        assets: state.assets,
        activeBackgroundId: state.activeBackgroundId,
        createdAt: state.createdAt,
        updatedAt: state.updatedAt,
        backgroundSyncInitialized: state.backgroundSyncInitialized,
      }),
    }),
  ),
);
