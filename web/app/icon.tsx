import { appIcon } from "@/components/app/app-icon";

// /icon/192 and /icon/512 (PNG): browser tab icon and the manifest's Android icons.
export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  return appIcon(String(await id) === "512" ? 512 : 192);
}
