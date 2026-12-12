/**
 * Small ring spinner for buttons that are waiting. Decorative (aria-hidden): the button carries
 * aria-busy and keeps its own name. `tone` "dark" for white buttons, "light" for dark ones.
 */
export function Spinner({ size = 20, tone = "light" }: { size?: number; tone?: "light" | "dark" }) {
  const ring = tone === "dark" ? "border-black/20 border-t-black" : "border-[#3A3A3A] border-t-white";
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 ${ring}`}
      style={{ width: size, height: size }}
    />
  );
}
