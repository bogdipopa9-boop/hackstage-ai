// Reads duration / width / height from a hidden <video> or <img> before upload (spec 07).

export type Measured = { duration?: number; width?: number; height?: number };

const TIMEOUT_MS = 8000;

export function measureVideo(url: string): Promise<Measured> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.playsInline = true;
    const done = (m: Measured) => {
      clearTimeout(timer);
      v.removeAttribute("src");
      v.load();
      resolve(m);
    };
    const timer = setTimeout(() => done({}), TIMEOUT_MS);
    v.onloadedmetadata = () =>
      done({
        duration: Number.isFinite(v.duration) ? v.duration : undefined,
        width: v.videoWidth || undefined,
        height: v.videoHeight || undefined,
      });
    v.onerror = () => done({});
    v.src = url;
  });
}

export function measureImage(url: string): Promise<Measured> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve({}), TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(timer);
      resolve({ width: img.naturalWidth || undefined, height: img.naturalHeight || undefined });
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve({});
    };
    img.src = url;
  });
}
