/** 48 px square thumbnail for upload rows. */
export function FileThumb({ url, type }: { url: string; type: "video" | "image" }) {
  return (
    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[10px] bg-[#141414]">
      {type === "video" ? (
        <video src={`${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : (
        <img src={url} alt="" className="h-full w-full object-cover" />
      )}
    </div>
  );
}
