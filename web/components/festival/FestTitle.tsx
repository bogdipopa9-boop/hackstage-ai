/** v2 themed heading: heading font, uppercase, optional accent-colored tail ("Camera is <off>"). */
export function FestTitle({
  text,
  accent,
  accentClass = "text-fest-primary",
  className = "",
  as: Tag = "h1",
}: {
  text: string;
  accent?: string;
  accentClass?: string;
  className?: string;
  as?: "h1" | "h2" | "div";
}) {
  return (
    <Tag className={`fest-heading m-0 ${className}`}>
      {text}
      {accent ? (
        <>
          {" "}
          <span className={accentClass}>{accent}</span>
        </>
      ) : null}
    </Tag>
  );
}

/** Splits a festival name so its last word can carry the accent ("Beach, <Please!>"). */
export function splitName(name: string): { text: string; accent?: string } {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return { text: name };
  return { text: words.slice(0, -1).join(" "), accent: words[words.length - 1] };
}
