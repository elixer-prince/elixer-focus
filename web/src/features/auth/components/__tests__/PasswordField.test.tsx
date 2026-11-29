import PasswordField from "@/features/auth/components/PasswordField";
import { fireEvent, render, screen } from "@testing-library/react";

describe("PasswordField", () => {
  it("toggles visibility with an accessible button", () => {
    render(<PasswordField label="Password" name="password" />);

    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(
      screen.getByRole("button", { name: "Hide password" }),
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });
});
