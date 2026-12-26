import { useLocation, Link } from "react-router";
import { Settings } from "lucide-react";

const SettingsLink = () => {
  const location = useLocation();
  const isSettingsRoute = location.pathname.startsWith("/settings");
  const backgroundLocation =
    location.pathname + location.search + location.hash;

  return (
    <Link
      aria-current={isSettingsRoute ? "page" : undefined}
      className={`grid min-w-0 grid-cols-[var(--sidebar-icon-size)_minmax(0,1fr)] items-center gap-(--sidebar-link-icon-gap) overflow-hidden rounded-md px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block) whitespace-nowrap transition-colors duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary) ${
        isSettingsRoute
          ? "text-primary bg-primary-content/10 pointer-events-none font-bold"
          : "border-primary-content/50 hover:bg-primary-content/4 hover:border-primary-content/75"
      }`.trim()}
      state={{ backgroundLocation, settingsModalDepth: 1 }}
      to="/settings/timer"
    >
      <Settings
        aria-hidden="true"
        className="size-(--sidebar-icon-size) shrink-0"
        focusable="false"
      />
      <span className="max-w-(--sidebar-link-label-max-width) min-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-500 group-data-[expanded=false]/sidebar:pointer-events-none group-data-[expanded=false]/sidebar:max-w-0 group-data-[expanded=true]/sidebar:max-w-(--sidebar-link-label-max-width)">
        Settings
      </span>
    </Link>
  );
};

export default SettingsLink;
