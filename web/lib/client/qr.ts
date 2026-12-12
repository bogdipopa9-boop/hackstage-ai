// QR code for the festival link (spec 05 dashboard empty state) and a PNG "QR poster".

import QRCode from "qrcode";

export type QrMatrix = { size: number; dark: (row: number, col: number) => boolean };

export function qrMatrix(text: string): QrMatrix {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  return { size: modules.size, dark: (r, c) => modules.get(r, c) === 1 };
}

/** One SVG path with a 1x1 square per dark module (viewBox 0 0 size size). */
export function qrPath(m: QrMatrix): string {
  let d = "";
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (m.dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    }
  }
  return d;
}

/** Festival link without the scheme, for display ("crowdcut.app/f/beach-please"). */
export function displayLink(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

const POSTER_W = 1080;
const POSTER_H = 1350;

/** Draws a black/white poster: festival name, a line of copy, the QR on white, the link. */
export function drawQrPoster(
  canvas: HTMLCanvasElement,
  { url, name, font }: { url: string; name: string; font: string },
): void {
  canvas.width = POSTER_W;
  canvas.height = POSTER_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.font = `700 34px ${font}`;
  ctx.fillText("CROWDCUT", POSTER_W / 2, 120);

  let size = 96;
  ctx.font = `700 ${size}px ${font}`;
  while (ctx.measureText(name).width > POSTER_W - 140 && size > 40) {
    size -= 4;
    ctx.font = `700 ${size}px ${font}`;
  }
  ctx.fillText(name, POSTER_W / 2, 270);

  ctx.font = `400 40px ${font}`;
  ctx.fillStyle = "#BDBDBD";
  ctx.fillText("Film it. Send it. Be in the aftermovie.", POSTER_W / 2, 345);

  const m = qrMatrix(url);
  const box = 640;
  const pad = 48;
  const x0 = (POSTER_W - box) / 2;
  const y0 = 420;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.roundRect(x0, y0, box, box, 36);
  ctx.fill();
  const cell = (box - pad * 2) / m.size;
  ctx.fillStyle = "#000";
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) {
      if (m.dark(r, c)) ctx.fillRect(x0 + pad + c * cell, y0 + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  ctx.fillStyle = "#fff";
  ctx.font = `600 44px ${font}`;
  ctx.fillText(displayLink(url), POSTER_W / 2, y0 + box + 110);
  ctx.fillStyle = "#8A8A8A";
  ctx.font = `400 32px ${font}`;
  ctx.fillText("Scan with your camera", POSTER_W / 2, y0 + box + 165);
}

export async function qrPosterBlob(opts: { url: string; name: string; font: string }): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  drawQrPoster(canvas, opts);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
