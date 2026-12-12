import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import { Suspense } from "react";
import { NavDirection } from "@/components/app/NavDirection";
import { PressHaptics } from "@/components/app/PressHaptics";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "CROWDCUT",
  description: "Festival clips, cut together.",
  applicationName: "CROWDCUT",
  // Home-screen web app on iPhone: full screen, drawn under a translucent status bar, so
  // env(safe-area-inset-top) (--safe-top / --top in globals.css) is the real status bar height.
  appleWebApp: {
    capable: true,
    title: "CROWDCUT",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // safe-area insets are real; screens pad with --top / --safe-bottom
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} h-full bg-black antialiased`}
      style={{ backgroundColor: "#000" }}
    >
      <body className="min-h-full flex flex-col bg-fest-bg text-fest-text font-fest-body">
        <PressHaptics />
        <Suspense fallback={null}>
          <NavDirection />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
