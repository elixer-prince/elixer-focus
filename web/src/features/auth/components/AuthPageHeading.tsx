import { useEffect } from "react";

interface AuthPageHeadingProps {
  eyebrow: string;
  title: string;
  description: string;
}

const AuthPageHeading = ({
  eyebrow,
  title,
  description,
}: AuthPageHeadingProps) => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} | Elixer Focus`;
    return () => {
      document.title = previousTitle;
    };
  }, [title]);

  return (
    <div className="space-y-3">
      <p className="text-primary text-sm font-semibold tracking-wide uppercase">
        {eyebrow}
      </p>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="text-base-content/70">{description}</p>
    </div>
  );
};

export default AuthPageHeading;
