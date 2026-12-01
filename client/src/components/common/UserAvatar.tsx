import { useState } from "react";
import { assetUrl } from "../../api/axios.js";

interface UserAvatarProps {
  avatarUrl: string | null;
  initials: string;
  // The image's alt text (the display name); empty when the name is already next to it.
  alt: string;
  // Size and text size, e.g. "h-9 w-9 text-sm".
  className: string;
}

// The logged-in account's round avatar (userIdentity): the logo, or the initials when there is none
// or it fails to load (a new upload gets a new URL and is tried again).
function UserAvatar({ avatarUrl, initials, alt, className }: UserAvatarProps) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  if (avatarUrl && failedLogo !== avatarUrl) {
    return (
      <img
        src={assetUrl(avatarUrl)}
        alt={alt}
        onError={() => setFailedLogo(avatarUrl)}
        className={`shrink-0 rounded-full object-cover ring-1 ring-neutral-200 ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden={alt === "" ? true : undefined}
      className={`flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800 ${className}`}
    >
      {initials}
    </span>
  );
}

export default UserAvatar;
