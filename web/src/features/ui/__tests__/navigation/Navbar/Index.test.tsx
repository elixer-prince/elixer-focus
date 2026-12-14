import Navbar from "@/features/ui/navigation/Navbar/components/Index";
import { render, screen } from "@testing-library/react";

vi.mock("@/features/ui/navigation/Navbar/components/CurrentTime", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Navbar/components/HamburgerMenu", () => ({
  default: () => null,
}));
vi.mock(
  "@/features/ui/navigation/Navbar/components/MobileLinkContainer",
  () => ({
    default: () => null,
  }),
);
vi.mock("@/features/ui/navigation/Navbar/components/SettingsLink", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Navbar/components/LoginLink", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/Navbar/components/AuthAccountAction", () => ({
  default: () => null,
}));
vi.mock("@/features/ui/navigation/NavLogo", () => ({ default: () => null }));
vi.mock("@/features/sync/components/SyncStatusIndicator", () => ({
  default: () => null,
}));
vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: null }),
}));

describe("Navbar", () => {
  it("smoothly follows the sidebar width", () => {
    render(<Navbar hasSidebar />);

    expect(screen.getByRole("navigation")).toHaveClass(
      "transition-[left,color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to]",
      "duration-500",
    );
  });
});
