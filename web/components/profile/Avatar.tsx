/** Round avatar: photo or the name's initial on a dark circle. */
export function Avatar({
  url,
  name,
  size = 40,
  className = "",
  style,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const initial = (name?.trim()[0] ?? "").toUpperCase();
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#141414] font-bold text-white ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4), ...style }}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : initial || null}
    </span>
  );
}
