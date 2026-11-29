import { Input, type InputProps } from "@/components/ui";
import { useState } from "react";

type PasswordFieldProps = Omit<InputProps, "type">;

const PasswordField = (props: PasswordFieldProps) => {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={isVisible ? "text" : "password"}
        className={`pr-20 ${props.className ?? ""}`.trim()}
      />
      <button
        type="button"
        className="text-base-content/70 hover:text-base-content focus-visible:outline-primary absolute top-7 right-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label={isVisible ? "Hide password" : "Show password"}
        aria-pressed={isVisible}
        onClick={() => setIsVisible((visible) => !visible)}
      >
        {isVisible ? "Hide" : "Show"}
      </button>
    </div>
  );
};

export default PasswordField;
