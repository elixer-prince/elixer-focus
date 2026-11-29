import { NavLink, useLocation } from "react-router";
import { useCloseNavbar } from "@/features/ui/navigation/Navbar/stores/navbar-store";

const LoginLink = ({ mobile = false }: { mobile?: boolean }) => {
  const location = useLocation();
  const closeNavbar = useCloseNavbar();

  return (
    <NavLink
      to="/auth/login"
      state={{
        from: {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        },
      }}
      onClick={mobile ? closeNavbar : undefined}
      className={
        mobile
          ? "rounded-box text-base-content focus-visible:outline-primary hover:bg-base-200 flex min-h-12 items-center border border-transparent px-4 py-3 transition-colors duration-500 focus-visible:outline-2 focus-visible:outline-offset-2"
          : "login-link btn btn-ghost"
      }
    >
      Login
    </NavLink>
  );
};

export default LoginLink;
