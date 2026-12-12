import Image from "next/image";
import crowd from "@/public/auth/festival-crowd.jpg";

/**
 * Backdrop of the sign-in and role screens: a festival crowd photo (stage, confetti, the people with
 * their hands up) under a 20 % black tint. The box is as tall as the screen minus the form (at least
 * 364 px) and the photo sits on its bottom edge, so the crowd lands just above the form instead of
 * under it. A black band at the top (~170 px) keeps the wordmark and motto readable over the
 * confetti; the photo is clear down to 110 px from the box's bottom, then fades to solid black where
 * the form starts (the sign-in form's own black fade begins at about the same line). `url`: another
 * photo (a remote URL) in place of the bundled one.
 */
export function AuthHero({ url }: { url?: string | null }) {
  return (
    <div className="absolute inset-x-0 top-0 h-[max(364px,calc(100dvh-360px))] overflow-hidden bg-black">
      <Image
        src={url ?? crowd}
        alt="A festival crowd under pink confetti in front of a lit stage"
        fill
        preload
        fetchPriority="high"
        unoptimized={Boolean(url)}
        placeholder={url ? "empty" : "blur"}
        sizes="(min-width: 480px) 480px, 100vw"
        className="object-cover object-bottom"
      />
      <div className="absolute inset-0 bg-black/20" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.85) 0, rgba(0,0,0,0.75) 96px, rgba(0,0,0,0) 170px, rgba(0,0,0,0) calc(100% - 110px), rgba(0,0,0,0.55) calc(100% - 50px), #000 100%)",
        }}
      />
    </div>
  );
}
