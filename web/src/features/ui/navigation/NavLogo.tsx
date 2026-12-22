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
      className={`${className ?? ""} ${showMark ? "flex items-center gap-(--sidebar-link-icon-gap) ps-(--sidebar-link-padding-inline)" : ""} select-none`.trim()}
    >
      {showMark && (
        <img
          src="/favicon.png"
          alt=""
          aria-hidden="true"
          className="size-(--sidebar-icon-size) shrink-0"
        />
      )}
      <span
        className={`navbar-logo inline-block text-2xl font-bold ${showMark ? "max-w-0 min-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-[max-width,opacity] duration-500 group-data-[expanded=true]/sidebar:max-w-(--sidebar-link-label-max-width) group-data-[expanded=true]/sidebar:opacity-100" : ""}`.trim()}
      >
        Elixer Focus
      </span>
    </Link>
  );
};

export default NavLogo;
