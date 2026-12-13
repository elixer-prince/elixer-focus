import { createContext, useContext } from "react";

export interface SidebarLayoutContextValue {
  isCollapsed: boolean;
  isTransitioning: boolean;
  toggleSidebar: () => void;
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
