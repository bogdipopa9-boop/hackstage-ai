// Pure helpers for the landing list (spec 05 "Landing" + "Landing blocks").

export type LatLng = { lat: number; lng: number };

export type LandingFestival = {
  slug: string;
  name: string;
  city: string;
  starts_on: string;
  ends_on: string;
  lat: number | null;
  lng: number | null;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Great-circle distance in km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "2.4 km" under 10 km, "38 km" above, "800 m" under 1 km. */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

function parts(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { y, m, d };
}

/** "10–13 Jul"; across months "30 Jul – 2 Aug"; same day "10 Jul"; across years adds the year. */
export function formatDateRange(startsOn: string, endsOn: string): string {
  const s = parts(startsOn);
  const e = parts(endsOn);
  const mon = (m: number) => MONTHS[m - 1] ?? "";
  if (s.y !== e.y) return `${s.d} ${mon(s.m)} ${s.y} – ${e.d} ${mon(e.m)} ${e.y}`;
  if (s.m !== e.m) return `${s.d} ${mon(s.m)} – ${e.d} ${mon(e.m)}`;
  if (s.d === e.d) return `${s.d} ${mon(s.m)}`;
  return `${s.d}–${e.d} ${mon(s.m)}`;
}

/** "18 July" style long date (upload-closed state). */
export function formatLongDate(iso: string): string {
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const { m, d } = parts(iso);
  return `${d} ${LONG[m - 1] ?? ""}`;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Client-side search by name and city, case and diacritics insensitive. */
export function filterFestivals<T extends Pick<LandingFestival, "name" | "city">>(list: T[], query: string): T[] {
  const q = fold(query);
  if (!q) return list;
  return list.filter((f) => fold(f.name).includes(q) || fold(f.city).includes(q));
}

/** Closest festival with coordinates, or null. */
export function closestFestival<T extends LandingFestival>(
  list: T[],
  pos: LatLng,
): { festival: T; km: number } | null {
  let best: { festival: T; km: number } | null = null;
  for (const f of list) {
    if (f.lat === null || f.lng === null) continue;
    const km = distanceKm(pos, { lat: f.lat, lng: f.lng });
    if (!best || km < best.km) best = { festival: f, km };
  }
  return best;
}

export type LandingLayout<T> = { expanded: T | null; distanceKm: number | null; rest: T[] };

/**
 * Which block is expanded: while searching none; with a location the closest (distance pill);
 * otherwise the one that starts soonest (no pill).
 */
export function landingLayout<T extends LandingFestival>(
  list: T[],
  opts: { query: string; position: LatLng | null },
): LandingLayout<T> {
  const filtered = filterFestivals(list, opts.query);
  if (opts.query.trim() || filtered.length === 0) return { expanded: null, distanceKm: null, rest: filtered };
  const near = opts.position ? closestFestival(filtered, opts.position) : null;
  if (near) {
    return { expanded: near.festival, distanceKm: near.km, rest: filtered.filter((f) => f !== near.festival) };
  }
  const soonest = [...filtered].sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
  return { expanded: soonest, distanceKm: null, rest: filtered.filter((f) => f !== soonest) };
}

/** The user's city shown top-right: the closest festival city if it is within `maxKm`. */
export function nearbyCity<T extends LandingFestival>(list: T[], pos: LatLng | null, maxKm = 30): string | null {
  if (!pos) return null;
  const near = closestFestival(list, pos);
  return near && near.km <= maxKm ? near.festival.city : null;
}
