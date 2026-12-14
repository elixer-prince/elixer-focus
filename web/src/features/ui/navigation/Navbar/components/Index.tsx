import CurrentTime from "@/features/ui/navigation/Navbar/components/CurrentTime";
import HamburgerMenu from "@/features/ui/navigation/Navbar/components/HamburgerMenu";
import MobileLinkContainer from "@/features/ui/navigation/Navbar/components/MobileLinkContainer";
import SettingsLink from "@/features/ui/navigation/Navbar/components/SettingsLink";
import LoginLink from "@/features/ui/navigation/Navbar/components/LoginLink";
import AuthAccountAction from "@/features/ui/navigation/Navbar/components/AuthAccountAction";
import NavLogo from "@/features/ui/navigation/NavLogo";
import SyncStatusIndicator from "@/features/sync/components/SyncStatusIndicator";
import { useAuth } from "@/features/auth/hooks/useAuth";

interface NavbarProps {
  hasSidebar?: boolean;
}

const Navbar = ({ hasSidebar = false }: NavbarProps) => {
  const { user } = useAuth();
  return (
    <>
      {/* Navbar */}
      <nav
        className={`border-b-base-content/50 fixed top-(--shell-viewport-edge-inset) right-(--shell-viewport-edge-inset) left-(--shell-viewport-edge-inset) z-40 flex h-(--navbar-height) items-start border-b shadow-md backdrop-blur-sm transition-[left,color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to] duration-500 ${hasSidebar ? "md:left-(--default-sidebar-width)" : ""}`}
      >
        {/* Wrapper Container */}
        <div className="flex min-h-(--navbar-content-min-height) w-full items-center justify-between p-(--navbar-content-padding)">
          {/* Left Container */}
          <div className="inner-left-container flex items-center gap-(--navbar-left-gap)">
            <HamburgerMenu />

            {/* Logo Container */}
            <div className="flex items-baseline gap-(--navbar-brand-gap) md:hidden">
              <NavLogo />
            </div>
          </div>

          {/* Inner Right Container */}
          <div className="flex items-center gap-(--navbar-actions-gap)">
            {user ? (
              <>
                <SyncStatusIndicator />
                <AuthAccountAction />
              </>
            ) : (
              <LoginLink />
            )}
            <CurrentTime />
            <SettingsLink />
          </div>
        </div>
      </nav>
      <MobileLinkContainer />
    </>
  );
};

export default Navbar;
