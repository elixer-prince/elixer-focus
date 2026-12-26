import { create } from "zustand";

type SettingsMobileNavigationState = {
  isOpen: boolean;
};

type SettingsMobileNavigationActions = {
  toggle: () => void;
  open: () => void;
  close: () => void;
};

export const useSettingsMobileNavigationStore = create<
  SettingsMobileNavigationState & SettingsMobileNavigationActions
>()((set) => ({
  isOpen: false,
  toggle: () => set((state) => ({ isOpen: !state.isOpen })),
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));

export const useSettingsMobileNavigationIsOpen = () =>
  useSettingsMobileNavigationStore((state) => state.isOpen);

export const useToggleSettingsMobileNavigation = () =>
  useSettingsMobileNavigationStore((state) => state.toggle);

export const useOpenSettingsMobileNavigation = () =>
  useSettingsMobileNavigationStore((state) => state.open);

export const useCloseSettingsMobileNavigation = () =>
  useSettingsMobileNavigationStore((state) => state.close);
