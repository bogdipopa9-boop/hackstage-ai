/** Organizer avatar: photo, or the initial in black on white (OrgOnboard / sidebar). */
export function OrgAvatar({ url, name, size = 30 }: { url?: string | null; name?: string | null; size?: number }) {
  const initial = (name?.trim()[0] ?? "").toUpperCase() || "·";
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white font-bold text-black"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial}
    </span>
  );
}
