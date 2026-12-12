/** 18.4 -> "0:18", 125 -> "2:05". Non-finite -> "0:00". */
export function formatDuration(seconds: number | null | undefined): string {
  const s = Number.isFinite(seconds) && seconds! > 0 ? Math.round(seconds!) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 84_000_000 -> "84 MB". */
export function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "1 clip" / "3 clips". */
export function clips(n: number): string {
  return `${n} clip${n === 1 ? "" : "s"}`;
}

/** Trim tooltip time, tenths floored: 1.27 -> "0:01.2", 65.4 -> "1:05.4". */
export function formatTenths(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const m = Math.floor(s / 60);
  const t = Math.floor((s - m * 60) * 10 + 1e-6) / 10;
  return `${m}:${t < 10 ? "0" : ""}${t.toFixed(1)}`;
}
