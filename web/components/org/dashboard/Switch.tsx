"use client";

/** Neutral on/off switch (white when on). */
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-[26px] w-11 shrink-0 rounded-[13px] transition-colors disabled:opacity-50"
      style={{ background: checked ? "#FFFFFF" : "#2A2A2A" }}
    >
      <span
        className="absolute top-[3px] h-5 w-5 rounded-full transition-[left]"
        style={{ left: checked ? 21 : 3, background: checked ? "#000" : "#8A8A8A" }}
      />
    </button>
  );
}
