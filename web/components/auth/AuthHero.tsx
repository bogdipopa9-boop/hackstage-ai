/** V2SignUp backdrop: the crowd photo (30 % tint) fading to black, behind the sign-in and role screens. */
export function AuthHero({ url }: { url: string | null }) {
  return (
    <div className="absolute inset-x-0 top-0 h-[480px] overflow-hidden bg-black">
      {url ? <img src={url} alt="A festival crowd" className="h-full w-full object-cover" style={{ objectPosition: "50% 100%" }} /> : null}
      <div className="absolute inset-0 bg-black/30" />
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0.8) 78%, #000 92%)",
        }}
      />
    </div>
  );
}
