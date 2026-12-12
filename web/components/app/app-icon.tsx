import { ImageResponse } from "next/og";

/** One "C" of the mark: a thick arc open to the right (100-unit canvas, centre line radius r). */
function arc(cx: number, cy: number, r: number, openDeg: number): string {
  const a = (openDeg * Math.PI) / 180;
  const x = cx + r * Math.cos(a);
  const dy = r * Math.sin(a);
  return `M ${x.toFixed(2)} ${(cy - dy).toFixed(2)} A ${r} ${r} 0 1 0 ${x.toFixed(2)} ${(cy + dy).toFixed(2)}`;
}

/**
 * The app icon (app/icon.tsx, app/apple-icon.tsx, manifest): black square, a bold geometric white
 * "CC". Drawn as SVG arcs, not text: ImageResponse only bundles a regular-weight font, and this needs
 * no font download at build time. The mark stays inside the maskable safe zone (80 % circle).
 */
export function appIcon(size: number): ImageResponse {
  const d = `${arc(33.5, 50, 13, 42)} ${arc(69.5, 50, 13, 42)}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#000000" }}>
        <svg width={size} height={size} viewBox="0 0 100 100">
          <path d={d} fill="none" stroke="#FFFFFF" strokeWidth={8} />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
