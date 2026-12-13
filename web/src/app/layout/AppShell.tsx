import { getDesignPreviewMode } from "@/app/routes/dev/designPreviewModes";
import SidebarLayoutProvider from "@/app/layout/SidebarLayoutProvider";
import MusicPlayer from "@/features/music-player/components/Index";
import { DEFAULT_THEME } from "@/stores/theme";
import { Outlet, useLocation, useMatches } from "react-router";

const AppShell = () => {
  const location = useLocation();
  const matches = useMatches();
  const isDesignPreview = matches.some(({ id }) => id === "design-preview");
  const isDefaultApp = matches.some(({ id }) => id === "default-app");
  const previewMode = getDesignPreviewMode(location.search);
  const placement = isDesignPreview
    ? previewMode === "shell"
      ? "sidebar"
      : previewMode === "player"
        ? "floating"
        : "hidden"
    : isDefaultApp
      ? "sidebar"
      : "floating";

  return (
    <SidebarLayoutProvider>
      <Outlet />
      <MusicPlayer
        placement={placement}
        theme={isDesignPreview ? DEFAULT_THEME : undefined}
      />
    </SidebarLayoutProvider>
  );
};

export default AppShell;
