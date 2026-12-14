import { SidebarLayoutContext } from "@/app/layout/SidebarLayoutContext";
import { useEffect, useRef, useState, type PropsWithChildren } from "react";

const SidebarLayoutProvider = ({ children }: PropsWithChildren) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const toggleSidebar = () => {
    setIsCollapsed((collapsed) => !collapsed);
    setIsTransitioning(true);

    if (transitionTimeoutRef.current) {
      clearTimeout(transitionTimeoutRef.current);
    }

    transitionTimeoutRef.current = setTimeout(() => {
      setIsTransitioning(false);
      transitionTimeoutRef.current = null;
    }, 450);
  };

  useEffect(
    () => () => {
      if (transitionTimeoutRef.current) {
        clearTimeout(transitionTimeoutRef.current);
      }
    },
    [],
  );

  return (
    <SidebarLayoutContext.Provider
      value={{ isCollapsed, isTransitioning, toggleSidebar }}
    >
      <div
        className="app-shell"
        data-sidebar-collapsed={isCollapsed ? "true" : "false"}
      >
        {children}
      </div>
    </SidebarLayoutContext.Provider>
  );
};

export default SidebarLayoutProvider;
