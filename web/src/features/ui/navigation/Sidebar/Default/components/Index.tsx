import { useSidebarLayout } from "@/app/layout/SidebarLayoutContext";
import { defaultLinks } from "@/features/ui/navigation/Sidebar/Default/constants/links";
import SidebarLink from "@/features/ui/navigation/Sidebar/Link";
import NavLogo from "@/features/ui/navigation/NavLogo";
import { useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

interface SidebarTooltip {
  anchor: HTMLLIElement;
  label: string;
  top: number;
}

const Sidebar = () => {
  const { isCollapsed, toggleSidebar } = useSidebarLayout();
  const [tooltip, setTooltip] = useState<SidebarTooltip | null>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);

  const showTooltip = (label: string, anchor: HTMLLIElement) => {
    if (!isCollapsed) return;

    const { height, top } = anchor.getBoundingClientRect();
    setTooltip({ anchor, label, top: top + height / 2 });
  };

  const clearTooltip = (anchor: HTMLLIElement) => {
    setTooltip((current) => (current?.anchor === anchor ? null : current));
  };

  const updateTooltipPosition = () => {
    setTooltip((current) => {
      if (!current) return current;

      const { height, top } = current.anchor.getBoundingClientRect();
      return { ...current, top: top + height / 2 };
    });
  };

  const handleToggle = () => {
    setTooltip(null);
    toggleSidebar();
  };

  return (
    // Default Sidebar
    <nav
      aria-label="Main navigation"
      className="default-sidebar group/sidebar border-r-base-content/50 bg-base-100/80 fixed top-(--shell-viewport-edge-inset) bottom-(--shell-viewport-edge-inset) left-(--shell-viewport-edge-inset) hidden w-(--default-sidebar-width) flex-col border-r px-(--sidebar-inset-inline) pt-(--sidebar-inset-block-start) pb-(--sidebar-inset-block-end) backdrop-blur-md transition-[width] duration-500 select-none md:flex"
      data-collapsed={isCollapsed ? "true" : "false"}
    >
      <div className="mb-(--sidebar-brand-link-gap) flex items-center justify-between">
        <div
          className="max-w-full min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-500 group-data-[collapsed=true]/sidebar:pointer-events-none group-data-[collapsed=true]/sidebar:max-w-0 group-data-[collapsed=true]/sidebar:opacity-0"
          inert={isCollapsed}
        >
          <NavLogo className="min-w-0 overflow-hidden whitespace-nowrap" />
        </div>
        <button
          type="button"
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!isCollapsed}
          aria-controls="default-sidebar-links"
          className="text-base-content grid size-(--sidebar-toggle-target-size) shrink-0 cursor-pointer place-items-center rounded-(--radius-field) bg-transparent group-data-[collapsed=true]/sidebar:translate-x-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
          onClick={handleToggle}
        >
          <svg
            aria-hidden="true"
            className="size-(--sidebar-icon-size) transition-transform duration-500 group-data-[collapsed=true]/sidebar:rotate-180"
            focusable="false"
            viewBox="0 0 24 24"
          >
            <path
              fill="currentColor"
              d="M16.5 16V8l-4 4zM5 21q-.825 0-1.412-.587T3 19V5q0-.825.588-1.412T5 3h14q.825 0 1.413.588T21 5v14q0 .825-.587 1.413T19 21zm5-2h9V5h-9z"
            />
          </svg>
        </button>
      </div>
      <ul
        className="flex min-h-0 flex-1 flex-col gap-(--sidebar-link-stack-gap) overflow-y-auto pb-(--sidebar-player-reserved-space) md:group-data-[collapsed=true]/sidebar:pb-0"
        id="default-sidebar-links"
        onScroll={updateTooltipPosition}
      >
        {defaultLinks.map((link) => (
          <li
            key={link.to}
            onBlur={(event) => {
              if (!event.currentTarget.matches(":hover")) {
                clearTooltip(event.currentTarget);
              }
            }}
            onFocus={(event) => showTooltip(link.label, event.currentTarget)}
            onMouseEnter={(event) =>
              showTooltip(link.label, event.currentTarget)
            }
            onMouseLeave={(event) => {
              const movedToTooltip =
                event.relatedTarget instanceof Node &&
                tooltipRef.current?.contains(event.relatedTarget);

              if (
                !movedToTooltip &&
                !event.currentTarget.contains(document.activeElement)
              ) {
                clearTooltip(event.currentTarget);
              }
            }}
          >
            <SidebarLink
              className="relative min-w-0 gap-(--sidebar-link-icon-gap) overflow-hidden px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block) whitespace-nowrap"
              to={link.to}
            >
              <link.icon
                className="size-(--sidebar-icon-size) shrink-0"
                aria-hidden="true"
                focusable="false"
              />
              <span className="max-w-(--sidebar-link-label-max-width) min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-500 group-data-[collapsed=true]/sidebar:pointer-events-none group-data-[collapsed=true]/sidebar:max-w-0 group-data-[collapsed=true]/sidebar:opacity-0">
                {link.label}
              </span>
            </SidebarLink>
          </li>
        ))}
      </ul>
      {isCollapsed &&
        tooltip &&
        createPortal(
          <span
            ref={tooltipRef}
            aria-hidden="true"
            className="rounded-box border-base-content/20 bg-base-100 text-base-content fixed top-(--sidebar-tooltip-block-position) left-(--default-sidebar-width) z-50 -translate-y-1/2 border px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block) whitespace-nowrap shadow-lg"
            data-testid="sidebar-link-tooltip"
            onMouseLeave={() => {
              if (
                !tooltip.anchor.matches(":hover") &&
                !tooltip.anchor.contains(document.activeElement)
              ) {
                clearTooltip(tooltip.anchor);
              }
            }}
            style={
              {
                "--sidebar-tooltip-block-position": `${tooltip.top}px`,
              } as CSSProperties
            }
          >
            {tooltip.label}
          </span>,
          tooltip.anchor.closest(".app-shell") ?? document.body,
        )}
    </nav>
  );
};

export default Sidebar;
