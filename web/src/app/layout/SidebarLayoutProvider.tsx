import { SidebarLayoutContext } from "@/app/layout/SidebarLayoutContext";
import { useState, type PropsWithChildren } from "react";

const SidebarLayoutProvider = ({ children }: PropsWithChildren) => {
  const [isPointerOver, setPointerOver] = useState(false);
  const [hasFocus, setFocusWithin] = useState(false);
  const [isPlayerPointerOver, setPlayerPointerOver] = useState(false);
  const [hasPlayerFocus, setPlayerFocusWithin] = useState(false);
  const isExpanded =
    isPointerOver || hasFocus || isPlayerPointerOver || hasPlayerFocus;

  return (
    <SidebarLayoutContext.Provider
      value={{
        isExpanded,
        setPointerOver,
        setFocusWithin,
        setPlayerPointerOver,
        setPlayerFocusWithin,
      }}
    >
      <div
        className="app-shell"
        data-sidebar-expanded={isExpanded ? "true" : "false"}
      >
        {children}
      </div>
    </SidebarLayoutContext.Provider>
  );
};

export default SidebarLayoutProvider;
