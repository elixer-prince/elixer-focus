import { createContext, useContext } from "react";

export interface SidebarLayoutContextValue {
  isExpanded: boolean;
  setPointerOver: (isPointerOver: boolean) => void;
  setFocusWithin: (hasFocus: boolean) => void;
  setPlayerPointerOver: (isPointerOver: boolean) => void;
  setPlayerFocusWithin: (hasFocus: boolean) => void;
}

export const SidebarLayoutContext =
  createContext<SidebarLayoutContextValue | null>(null);

export const useSidebarLayout = () => {
  const context = useContext(SidebarLayoutContext);

  if (!context) {
    throw new Error(
      "useSidebarLayout must be used within SidebarLayoutProvider",
    );
  }

  return context;
};
