import { useState } from "react";

const demoProfileAvatarUrls = new Map<string, string>([
  ["alice", "https://picsum.photos/seed/elixer-alice/128/128"],
  ["bob", "https://picsum.photos/seed/elixer-bob/128/128"],
  ["carol", "https://picsum.photos/seed/elixer-carol/128/128"],
  ["dana", "https://picsum.photos/seed/elixer-dana/128/128"],
]);

const DemoProfileAvatar = ({
  username,
  className,
  fallbackText,
}: {
  username: string;
  className: string;
  fallbackText?: string;
}) => {
  const [hasImageError, setHasImageError] = useState(false);
  const imageUrl = demoProfileAvatarUrls.get(username.toLowerCase());

  if (!imageUrl || hasImageError) {
    return (
      <span aria-hidden="true" className={className}>
        {fallbackText ?? username.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      className={`demo-profile-avatar ${className} object-cover`}
      src={imageUrl}
      alt=""
      width={128}
      height={128}
      onError={() => setHasImageError(true)}
    />
  );
};

export default DemoProfileAvatar;
