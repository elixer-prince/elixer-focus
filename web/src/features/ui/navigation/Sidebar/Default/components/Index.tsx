import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import { defaultLinkSections } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import SidebarLink from "@/features/ui/navigation/Sidebar/Link";
import NavLogo from "@/features/ui/navigation/NavLogo";
import SettingsLink from "@/features/ui/navigation/Sidebar/Default/components/SettingsLink";
import { useEffect, type FocusEvent, type MouseEvent } from "react";

const Sidebar = () => {
  const { isExpanded, setPointerOver, setFocusWithin } = useSidebarLayout();

  useEffect(
    () => () => {
      setPointerOver(false);
      setFocusWithin(false);
    },
    [setFocusWithin, setPointerOver],
  );

  const handleBlurCapture = (event: FocusEvent<HTMLElement>) => {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }

    setFocusWithin(false);
  };

  const handleFocusCapture = (event: FocusEvent<HTMLElement>) => {
    setFocusWithin(
      event.target instanceof HTMLElement &&
        event.target.matches(":focus-visible"),
    );
  };

  const handleMouseLeave = (event: MouseEvent<HTMLElement>) => {
    const nextTarget = event.relatedTarget;

    if (
      nextTarget instanceof Element &&
      nextTarget.closest('.music-player[data-placement="sidebar"]')
    ) {
      return;
    }

    setPointerOver(false);
  };

  return (
    // Default Sidebar
    <nav
      aria-label="Main navigation"
      className="default-sidebar group/sidebar border-r-base-content/25 bg-base-300 fixed top-(--shell-viewport-edge-inset) bottom-(--shell-viewport-edge-inset) left-(--shell-viewport-edge-inset) z-40 hidden w-(--default-sidebar-width) flex-col border-r px-(--sidebar-inset-inline) pt-(--sidebar-inset-block-start) pb-(--sidebar-inset-block-end) backdrop-blur-md transition-[width] duration-500 select-none data-[expanded=true]:w-(--sidebar-width) md:flex"
      data-expanded={isExpanded ? "true" : "false"}
      onBlurCapture={handleBlurCapture}
      onFocusCapture={handleFocusCapture}
      onMouseEnter={() => setPointerOver(true)}
      onMouseLeave={handleMouseLeave}
    >
      <div className="mb-(--sidebar-brand-link-gap) flex items-center justify-between">
        <NavLogo
          className="min-w-0 overflow-hidden whitespace-nowrap"
          showMark
        />
      </div>
      <ul
        className="flex min-h-0 flex-1 flex-col gap-(--sidebar-link-stack-gap) overflow-y-auto pb-(--sidebar-player-reserved-space)"
        id="default-sidebar-links"
      >
        {defaultLinkSections.map((section) => (
          <li key={section.label}>
            {isExpanded && (
              <h2 className="text-base-content/60 px-(--sidebar-link-padding-inline) pb-(--sidebar-link-stack-gap) text-xs font-semibold tracking-wide">
                {section.label}
              </h2>
            )}
            <ul className="flex flex-col gap-(--sidebar-link-stack-gap)">
              {section.links.map((link) => (
                <li key={link.to}>
                  <SidebarLink
                    className="group relative grid min-w-0 grid-cols-[var(--sidebar-icon-size)_minmax(0,1fr)] gap-(--sidebar-link-icon-gap) overflow-hidden px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block) whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
                    to={link.to}
                  >
                    <link.icon
                      className="size-(--sidebar-icon-size) shrink-0 transition-transform duration-200 group-hover:scale-105"
                      aria-hidden="true"
                      focusable="false"
                    />
                    <span className="max-w-(--sidebar-link-label-max-width) min-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-500 group-data-[expanded=false]/sidebar:pointer-events-none group-data-[expanded=false]/sidebar:max-w-0 group-data-[expanded=true]/sidebar:max-w-(--sidebar-link-label-max-width)">
                      {link.label}
                    </span>
                  </SidebarLink>
                </li>
              ))}
            </ul>
          </li>
        ))}
        <li>
          <SettingsLink />
        </li>
      </ul>
    </nav>
  );
};

export default Sidebar;
