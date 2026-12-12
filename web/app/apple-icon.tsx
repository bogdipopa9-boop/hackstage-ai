import { appIcon } from "@/components/app/app-icon";

// iPhone home-screen icon (apple-touch-icon); iOS rounds the corners itself.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return appIcon(180);
}
