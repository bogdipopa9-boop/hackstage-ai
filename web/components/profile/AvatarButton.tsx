"use client";

import type { CSSProperties } from "react";
import { Avatar } from "./Avatar";

/**
 * The profile picture as one button (12 Dec, Razvan's request): tapping anywhere on the circle, or on the
 * camera badge inside it, opens the photo picker. Disabled while a photo is saving.
 */
export function AvatarButton({
  url,
  name,
  size,
  busy = false,
  onPick,
  badge = 34,
  className = "",
  avatarClassName = "",
  avatarStyle,
}: {
  url: string | null | undefined;
  name: string | null | undefined;
  size: number;
  busy?: boolean;
  onPick: () => void;
  badge?: number;
  className?: string;
  avatarClassName?: string;
  avatarStyle?: CSSProperties;
}) {
  const icon = Math.round(badge * 0.45);
  return (
    <button
      type="button"
      aria-label={url ? "Change profile photo" : "Add a profile photo"}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={onPick}
      className={`relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white disabled:opacity-60 ${className}`}
    >
      <Avatar url={url} name={name} size={size} className={avatarClassName} style={avatarStyle} />
      <span
        aria-hidden="true"
        className="absolute -bottom-1 -right-1 flex items-center justify-center rounded-full border-black bg-white"
        style={{ width: badge, height: badge, borderWidth: badge < 30 ? 2 : 3 }}
      >
        <svg width={icon} height={icon} viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      </span>
    </button>
  );
}
