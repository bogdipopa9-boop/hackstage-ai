// Small built-in list of Romanian festival cities for the listing city picker (spec 05 GUESS:
// "a city picker that fills coordinates is enough").

export type City = { name: string; lat: number; lng: number };

export const RO_CITIES: readonly City[] = [
  { name: "Bucharest", lat: 44.4268, lng: 26.1025 },
  { name: "Cluj-Napoca", lat: 46.7712, lng: 23.6236 },
  { name: "Bonțida", lat: 46.9139, lng: 23.8131 },
  { name: "Constanța", lat: 44.1598, lng: 28.6348 },
  { name: "Mamaia", lat: 44.2489, lng: 28.6197 },
  { name: "Costinești", lat: 43.9483, lng: 28.6347 },
  { name: "Vama Veche", lat: 43.7517, lng: 28.5753 },
  { name: "Timișoara", lat: 45.7489, lng: 21.2087 },
  { name: "Iași", lat: 47.1585, lng: 27.6014 },
  { name: "Brașov", lat: 45.6427, lng: 25.5887 },
  { name: "Râșnov", lat: 45.5917, lng: 25.4606 },
  { name: "Sibiu", lat: 45.7983, lng: 24.1256 },
  { name: "Oradea", lat: 47.0465, lng: 21.9189 },
  { name: "Arad", lat: 46.1866, lng: 21.3123 },
  { name: "Craiova", lat: 44.3302, lng: 23.7949 },
  { name: "Târgu Mureș", lat: 46.5455, lng: 24.5625 },
  { name: "Sighișoara", lat: 46.2197, lng: 24.7964 },
  { name: "Baia Mare", lat: 47.6567, lng: 23.5850 },
  { name: "Suceava", lat: 47.6514, lng: 26.2556 },
  { name: "Galați", lat: 45.4353, lng: 28.0080 },
];

export const foldName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s-]+/g, " ")
    .trim();

/** Exact city match, ignoring case, diacritics, dashes and extra spaces ("cluj napoca" -> Cluj-Napoca). */
export function findCity(name: string, list: readonly City[] = RO_CITIES): City | null {
  const q = foldName(name);
  if (!q) return null;
  return list.find((c) => foldName(c.name) === q) ?? null;
}

/** Cities whose name starts with the query first, then those that contain it. Empty query -> all. */
export function searchCities(query: string, list: readonly City[] = RO_CITIES): City[] {
  const q = foldName(query);
  if (!q) return [...list];
  const starts = list.filter((c) => foldName(c.name).startsWith(q));
  const contains = list.filter((c) => !starts.includes(c) && foldName(c.name).includes(q));
  return [...starts, ...contains];
}
