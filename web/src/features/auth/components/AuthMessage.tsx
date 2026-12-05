import type { ReactNode } from "react";

interface AuthMessageProps {
  children: ReactNode;
  tone?: "error" | "info" | "success";
}

const toneClasses = {
  error: "alert-error",
  info: "alert-info",
  success: "alert-success",
};

const AuthMessage = ({ children, tone = "info" }: AuthMessageProps) => (
  <div
    className={`alert ${toneClasses[tone]} text-sm`}
    role={tone === "error" ? "alert" : "status"}
    aria-live={tone === "error" ? "assertive" : "polite"}
  >
    <span>{children}</span>
  </div>
);

export default AuthMessage;
