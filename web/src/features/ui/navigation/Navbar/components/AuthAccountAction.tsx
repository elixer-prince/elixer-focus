import { Button } from "@/components/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useCloseNavbar } from "@/features/ui/navigation/Navbar/stores/navbar-store";

const AuthAccountAction = ({ mobile = false }: { mobile?: boolean }) => {
  const { user, logout } = useAuth();
  const closeNavbar = useCloseNavbar();
  if (!user) return null;

  const handleSignOut = () => {
    if (mobile) closeNavbar();
    void logout();
  };

  return (
    <div
      className={
        mobile
          ? "border-base-content/10 flex flex-col gap-2 border-t px-4 pt-4"
          : "flex items-center gap-3"
      }
    >
      <span className="text-base-content max-w-40 truncate text-sm font-semibold">
        {user.name}
      </span>
      <Button
        color={mobile ? "ghost" : "outline"}
        size={mobile ? "md" : "sm"}
        className={mobile ? "justify-start" : ""}
        onClick={handleSignOut}
      >
        Sign out
      </Button>
    </div>
  );
};

export default AuthAccountAction;
