import type { PropsWithChildren } from "react";
import { NavLink } from "react-router";

interface LinkProps {
  to: string;
  className?: string;
}

const SidebarLink = ({
  to,
  children,
  className,
}: PropsWithChildren<LinkProps>) => {
  return (
    <NavLink
      className={({ isActive }) => {
        const layoutClasses =
          className ??
          "flex gap-(--sidebar-link-icon-gap) px-(--sidebar-link-padding-inline) py-(--sidebar-link-padding-block)";
        const classes = `items-center rounded-md transition-colors duration-500 ${layoutClasses}`;

        return `${classes} ${
          isActive
            ? "text-primary bg-primary-content/10 pointer-events-none font-bold"
            : "border-primary-content/50 hover:bg-primary-content/4 hover:border-primary-content/75"
        }`.trim();
      }}
      to={to}
    >
      {children}
    </NavLink>
  );
};

export default SidebarLink;
