"use client";

import { useMemo } from "react";
import { qrMatrix, qrPath } from "@/lib/client/qr";

/** Black-on-white QR (SVG) for a URL. */
export function QrCode({ url, size = 196, label }: { url: string; size?: number; label: string }) {
  const m = useMemo(() => (url ? qrMatrix(url) : null), [url]);
  return (
    <div
      role="img"
      aria-label={label}
      className="shrink-0 rounded-2xl bg-white p-3.5"
      style={{ width: size, height: size }}
    >
      {m ? (
        <svg viewBox={`0 0 ${m.size} ${m.size}`} width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true">
          <path d={qrPath(m)} fill="#000" />
        </svg>
      ) : null}
    </div>
  );
}
