import Image from "next/image";
import crowd from "@/public/auth/festival-crowd.jpg";

/**
 * Backdrop of the sign-in and role screens: a festival crowd photo (stage, confetti) under a 20 % black
 * tint. A black band at the top keeps the wordmark and motto readable over the confetti; the photo is
 * clear in the middle, then fades to solid black where the form starts. `url`: another photo (a remote
 * URL) in place of the bundled one.
 */
export function AuthHero({ url }: { url?: string | null }) {
  return (
    <div className="absolute inset-x-0 top-0 h-[600px] overflow-hidden bg-black">
      <Image
        src={url ?? crowd}
        alt="A festival crowd under pink confetti in front of a lit stage"
        fill
        preload
        fetchPriority="high"
        unoptimized={Boolean(url)}
        placeholder={url ? "empty" : "blur"}
        sizes="(min-width: 480px) 480px, 100vw"
        className="object-cover object-[50%_40%]"
      />
      <div className="absolute inset-0 bg-black/20" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.75) 16%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.45) 62%, rgba(0,0,0,0.85) 78%, #000 92%)",
        }}
      />
    </div>
  );
}
