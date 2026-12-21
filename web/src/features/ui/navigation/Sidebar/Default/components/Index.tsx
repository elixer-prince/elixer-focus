import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import { defaultLinks } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import SidebarLink from "@/features/ui/navigation/Sidebar/Link";
import NavLogo from "@/features/ui/navigation/NavLogo";
import { useEffect, type FocusEvent } from "react";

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

  return (
    // Default Sidebar
    <nav
      aria-label="Main navigation"
      className="default-sidebar group/sidebar border-r-base-content/50 bg-base-100/80 fixed top-(--shell-viewport-edge-inset) bottom-(--shell-viewport-edge-inset) left-(--shell-viewport-edge-inset) z-40 hidden w-(--default-sidebar-width) flex-col border-r px-(--sidebar-inset-inline) pt-(--sidebar-inset-block-start) pb-(--sidebar-inset-block-end) backdrop-blur-md transition-[width] duration-500 select-none data-[expanded=true]:w-(--sidebar-width) md:flex"
      data-expanded={isExpanded ? "true" : "false"}
      onBlurCapture={handleBlurCapture}
      onFocusCapture={() => setFocusWithin(true)}
      onMouseEnter={() => setPointerOver(true)}
      onMouseLeave={() => setPointerOver(false)}
    >
      <div className="mb-(--sidebar-brand-link-gap) flex items-center justify-between">
        <div
          className="max-w-full min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-500 group-data-[expanded=false]/sidebar:pointer-events-none group-data-[expanded=false]/sidebar:max-w-0 group-data-[expanded=false]/sidebar:opacity-0"
          inert={!isExpanded}
        >
          <NavLogo className="min-w-0 overflow-hidden whitespace-nowrap" />
        </div>
      </div>
      <ul
        className="flex min-h-0 flex-1 flex-col gap-(--sidebar-link-stack-gap) overflow-y-auto pb-(--sidebar-player-reserved-space)"
        id="default-sidebar-links"
      >
        {defaultLinks.map((link) => (
          <li key={link.to}>
            <SidebarLink
              className="relative min-w-0 gap-(--sidebar-link-icon-gap) overflow-hidden px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block) whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
              to={link.to}
            >
              <link.icon
                className="size-(--sidebar-icon-size) shrink-0"
                aria-hidden="true"
                focusable="false"
              />
              <span className="max-w-(--sidebar-link-label-max-width) min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-500 group-data-[expanded=false]/sidebar:pointer-events-none group-data-[expanded=false]/sidebar:max-w-0 group-data-[expanded=false]/sidebar:opacity-0">
                {link.label}
              </span>
            </SidebarLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default Sidebar;
