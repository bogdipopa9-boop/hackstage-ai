// Demo-size photos (decided 12 Dec): downscale on the device to a 2048 px long edge, JPEG 0.85.

export const PHOTO_LONG_EDGE = 2048;
export const PHOTO_QUALITY = 0.85;

/** Target size keeping the aspect ratio, or null when the image is already within `longEdge`. */
export function fitLongEdge(
  width: number,
  height: number,
  longEdge = PHOTO_LONG_EDGE,
): { width: number; height: number } | null {
  if (!(width > 0 && height > 0)) return null;
  const long = Math.max(width, height);
  if (long <= longEdge) return null;
  const scale = longEdge / long;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** "IMG_1.HEIC" -> "IMG_1.jpg". */
export function jpegName(name: string): string {
  const base = name.replace(/\.[^./]+$/, "");
  return `${base || "photo"}.jpg`;
}

export type DownscaleResult = { file: File; width?: number; height?: number };

/**
 * Downscales a photo in the browser. Returns the original file when it is already small enough,
 * or when the browser cannot decode it (e.g. HEIC outside Safari).
 */
export async function downscaleImage(file: File, longEdge = PHOTO_LONG_EDGE): Promise<DownscaleResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { file };
  }
  try {
    const target = fitLongEdge(bitmap.width, bitmap.height, longEdge);
    if (!target) return { file, width: bitmap.width, height: bitmap.height };
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { file, width: bitmap.width, height: bitmap.height };
    ctx.drawImage(bitmap, 0, 0, target.width, target.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
    if (!blob) return { file, width: bitmap.width, height: bitmap.height };
    return {
      file: new File([blob], jpegName(file.name), { type: "image/jpeg", lastModified: file.lastModified }),
      width: target.width,
      height: target.height,
    };
  } finally {
    bitmap.close();
  }
}
