import { Link } from "react-router";

const NavLogo = ({
  className,
  showMark = false,
}: {
  className?: string;
  showMark?: boolean;
}) => {
  return (
    <Link
      aria-label="Elixer Focus logo"
      to={"/"}
      className={`${className ?? ""} ${showMark ? "group/logo flex items-center gap-(--sidebar-link-icon-gap) ps-(--sidebar-link-padding-inline)" : ""} select-none`.trim()}
    >
      {showMark && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          className="text-primary size-(--sidebar-icon-size) shrink-0 transition-transform duration-500 group-hover/logo:scale-[1.03]"
        >
          <path
            d="M12 3a9 9 0 1 0 9 9"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M12 7a5 5 0 1 0 5 5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      )}
      <span
        className={`navbar-logo inline-block text-2xl font-bold ${showMark ? "max-w-0 min-w-0 -translate-x-2 overflow-hidden whitespace-nowrap transition-[max-width,transform] duration-500 group-data-[expanded=true]/sidebar:max-w-(--sidebar-link-label-max-width) group-data-[expanded=true]/sidebar:translate-x-0" : ""}`.trim()}
      >
        Elixer Focus
      </span>
    </Link>
  );
};

export default NavLogo;
