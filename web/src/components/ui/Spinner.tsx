import { forwardRef } from "react";
import { LoaderCircle } from "lucide-react";

export interface SpinnerProps extends React.SVGProps<SVGSVGElement> {
  size?: "xs" | "sm" | "md" | "lg";
  color?: "primary" | "secondary" | "neutral" | "accent";
}

const sizeMap: Record<"xs" | "sm" | "md" | "lg", number> = {
  xs: 12,
  sm: 16,
  md: 24,
  lg: 32,
};

const colorMap: Record<"primary" | "secondary" | "neutral" | "accent", string> =
  {
    primary: "text-primary",
    secondary: "text-secondary",
    neutral: "text-neutral",
    accent: "text-accent",
  };

const Spinner = forwardRef<SVGSVGElement, SpinnerProps>(
  ({ size = "md", color = "primary", className, ...rest }, ref) => {
    const dimension = sizeMap[size];
    const colorClass = colorMap[color];

    return (
      <LoaderCircle
        ref={ref}
        className={`animate-spin ${colorClass} ${className || ""}`}
        width={dimension}
        height={dimension}
        {...rest}
      />
    );
  },
);

Spinner.displayName = "Spinner";

export default Spinner;
