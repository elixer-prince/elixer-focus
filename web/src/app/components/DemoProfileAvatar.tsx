import { useState } from "react";
import { getDemoProfile } from "@/app/data/demo-profiles";

const DemoProfileAvatar = ({
  username,
  className,
  fallbackText,
  alt = "",
}: {
  username: string;
  className: string;
  fallbackText?: string;
  alt?: string;
}) => {
  const [hasImageError, setHasImageError] = useState(false);
  const imageUrl = getDemoProfile(username)?.avatarUrl;

  if (!imageUrl || hasImageError) {
    return (
      <span
        aria-hidden={alt ? undefined : true}
        aria-label={alt || undefined}
        className={className}
        role={alt ? "img" : undefined}
      >
        {fallbackText ?? username.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className={`demo-profile-avatar ${className} object-cover`}
      src={imageUrl}
      alt={alt}
      width={128}
      height={128}
      onError={() => setHasImageError(true)}
    />
  );
};

export default DemoProfileAvatar;
