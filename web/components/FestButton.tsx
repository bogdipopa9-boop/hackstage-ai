import type { ButtonHTMLAttributes } from "react";

export type FestButtonStyle = "filled" | "outline" | "ghost";

/** Themed button; every value comes from the --btn-* / --c-* CSS variables. */
export function FestButton({
  variant = "filled",
  className = "",
  style,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: FestButtonStyle }) {
  const base: React.CSSProperties = {
    borderRadius: "var(--btn-radius)",
    padding: "var(--btn-py) var(--btn-px)",
    boxShadow: "var(--btn-shadow)",
    borderStyle: "solid",
    fontFamily: "var(--font-body)",
    cursor: "pointer",
  };
  const variants: Record<FestButtonStyle, React.CSSProperties> = {
    filled: {
      background: "var(--c-primary)",
      color: "var(--c-on-primary)",
      borderWidth: "var(--btn-border)",
      borderColor: "var(--c-primary)",
    },
    outline: {
      background: "transparent",
      color: "var(--c-primary)",
      borderWidth: "max(var(--btn-border), 2px)",
      borderColor: "var(--c-primary)",
    },
    ghost: {
      background: "transparent",
      color: "var(--c-primary)",
      borderWidth: "0px",
      borderColor: "transparent",
      boxShadow: "none",
    },
  };
  return <button className={className} style={{ ...base, ...variants[variant], ...style }} {...rest} />;
}
