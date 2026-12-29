// Areas and straight-line distance for the locker picker. The store sends positions but no area, so each locker takes
// the area of the nearest reference point (the positions on Chui's public list, Dec 2026, grouped by our area names).

export type Point = { lat: number; lon: number };

export const AREAS = ["Athi River and Kitengela", "City centre (CBD)", "Eastlands", "Embakasi and airport", "Karen and Lang'ata", "Kiambu Road and Kiambu", "Kikuyu, Gitaru and Rironi", "Kileleshwa and Lavington", "Kilimani and Hurlingham", "Mombasa Road", "Ngara and Pangani", "Ngong", "Ngong Road", "Rongai", "Ruai and Utawala", "Ruiru", "Runda, Ruaka and Gigiri", "Syokimau", "Thika Road and Roysambu", "Upper Hill and South B", "Westlands and Parklands"];

/** [latitude, longitude, index into AREAS] */
const REFERENCE: [number, number, number][] = [
  [-1.14549, 36.96037, 15], [-1.23218, 36.87267, 18], [-1.28864, 36.97172, 14], [-1.2594, 36.77841, 7],
  [-1.28564, 36.82872, 1], [-1.16975, 36.97115, 15], [-1.27408, 36.81895, 10], [-1.2152, 36.86789, 18],
  [-1.30136, 36.78099, 8], [-1.28103, 36.90575, 2], [-1.307, 36.81889, 19], [-1.24947, 36.861, 18],
  [-1.32811, 36.88207, 3], [-1.36447, 36.91161, 17], [-1.32373, 36.84405, 9], [-1.36853, 36.91679, 17],
  [-1.33001, 36.86468, 9], [-1.36314, 36.92246, 17], [-1.21921, 36.77808, 16], [-1.17012, 36.82713, 5],
  [-1.35181, 36.65943, 11], [-1.29578, 36.80227, 8], [-1.28441, 36.74298, 12], [-1.32232, 36.80217, 19],
  [-1.2871, 36.88104, 2], [-1.16195, 36.8216, 5], [-1.2165, 36.88483, 18], [-1.26405, 36.80925, 20],
  [-1.32032, 36.70412, 4], [-1.28269, 36.82417, 1], [-1.35706, 36.762, 4], [-1.33853, 36.73546, 4],
  [-1.2631, 36.80262, 20], [-1.24483, 36.66549, 6], [-1.28909, 36.79153, 8], [-1.28625, 36.79661, 8],
  [-1.21168, 36.79569, 16], [-1.13923, 36.63571, 6], [-1.29142, 36.79046, 8], [-1.39621, 36.73768, 13],
  [-1.27911, 36.76966, 7], [-1.29666, 36.75838, 12], [-1.21516, 36.89183, 18], [-1.34348, 36.76549, 4],
  [-1.29897, 36.75973, 12], [-1.17466, 36.75892, 16], [-1.22951, 36.87841, 18], [-1.22779, 36.84048, 5],
  [-1.30011, 36.7872, 8], [-1.29298, 36.79125, 8], [-1.21704, 36.82349, 5], [-1.31695, 36.7182, 4],
  [-1.28165, 36.81878, 1], [-1.27788, 36.88408, 2], [-1.30144, 36.83278, 19], [-1.31299, 36.85553, 9],
  [-1.19722, 36.83675, 5], [-1.20939, 36.78836, 16], [-1.2829, 36.95927, 14], [-1.26436, 36.9848, 14],
  [-1.19911, 36.90102, 18], [-1.23333, 36.8726, 18], [-1.17092, 36.91796, 15], [-1.26968, 36.88041, 2],
  [-1.18313, 36.99249, 15], [-1.28613, 36.82661, 1], [-1.28685, 36.82672, 1], [-1.27499, 37.00407, 14],
  [-1.25934, 36.82647, 10], [-1.3007, 36.81963, 19], [-1.32846, 36.89062, 3], [-1.37185, 36.93553, 17],
  [-1.37708, 36.92639, 17], [-1.32602, 36.85036, 9], [-1.27251, 36.83556, 10], [-1.14968, 36.9576, 15],
  [-1.25367, 36.93407, 14], [-1.39601, 36.75344, 13], [-1.28785, 36.76154, 7], [-1.39253, 36.76641, 13],
  [-1.29102, 36.8274, 1], [-1.29783, 36.79416, 8], [-1.28511, 36.83164, 1], [-1.30676, 36.73617, 4],
  [-1.2587, 36.78132, 20], [-1.28794, 36.82103, 1], [-1.28886, 36.80635, 8], [-1.28734, 36.82449, 1],
  [-1.29173, 36.78473, 8], [-1.3343, 36.89344, 3], [-1.37896, 36.92378, 17], [-1.4617, 37.01171, 0],
  [-1.52531, 36.94501, 0], [-1.31097, 36.83757, 19], [-1.44834, 36.96869, 0], [-1.30228, 36.82558, 19],
  [-1.306, 36.84137, 19], [-1.26688, 36.90548, 2], [-1.29796, 36.87079, 2], [-1.34504, 36.90034, 3],
  [-1.22502, 36.79094, 16], [-1.21728, 36.8352, 5], [-1.12412, 36.95509, 15], [-1.22896, 36.87935, 18],
  [-1.2039, 36.8322, 5], [-1.21071, 36.87601, 18], [-1.35477, 36.89907, 17], [-1.21853, 36.77487, 16],
  [-1.23215, 36.80381, 16], [-1.25358, 36.85788, 10], [-1.27351, 37.03722, 14], [-1.22765, 36.88321, 18],
  [-1.19298, 36.77797, 16], [-1.15077, 36.93506, 15], [-1.16704, 36.96153, 15], [-1.32792, 36.71122, 4],
  [-1.39657, 36.76212, 13], [-1.30001, 36.78837, 8], [-1.27939, 36.78316, 7], [-1.35438, 36.65733, 11],
  [-1.29882, 36.77676, 8], [-1.32448, 36.80319, 19], [-1.21661, 36.97359, 14], [-1.28166, 36.8274, 1],
  [-1.28611, 36.82135, 1], [-1.265, 36.73808, 7], [-1.23046, 36.68397, 6], [-1.43651, 36.97512, 0],
  [-1.32825, 36.87472, 9], [-1.31355, 36.91507, 3], [-1.35545, 36.90735, 17],
];

export function kmBetween(a: Point, b: Point): number {
  const r = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

export function farWords(k: number): string {
  if (k < 0.95) return Math.max(1, Math.round(k * 10)) * 100 + " m";
  return (k < 10 ? k.toFixed(1) : String(Math.round(k))) + " km";
}

export function areaOf(p: Point): string {
  let best = 0;
  let area = 0;
  let found = Infinity;
  for (const [lat, lon, i] of REFERENCE) {
    best = kmBetween(p, { lat, lon });
    if (best < found) { found = best; area = i; }
  }
  return AREAS[area];
}

export type Place = Point & { name: string };

/** What the search box knows: town and estate names, then each locker area at the middle of its lockers. Far towns are
 *  here so someone outside Nairobi is told there is no locker near them. */
export const PLACES: Place[] = [
  ...([
    ["Kilimani", -1.2921, 36.787], ["Westlands", -1.2676, 36.8108], ["Karen", -1.3197, 36.7073], ["Nairobi CBD", -1.2864, 36.823],
    ["Embakasi", -1.319, 36.9], ["Ruiru", -1.1487, 36.963], ["Rongai", -1.396, 36.751], ["Kitengela", -1.4757, 36.9606],
    ["Kikuyu", -1.2463, 36.6629], ["Thika", -1.0388, 37.0834], ["Machakos", -1.5177, 37.2634], ["Naivasha", -0.7172, 36.431],
    ["Nakuru", -0.3031, 36.08], ["Nyeri", -0.4201, 36.9476], ["Meru", 0.047, 37.649], ["Eldoret", 0.5143, 35.2698],
    ["Kisumu", -0.0917, 34.768], ["Mombasa", -4.0435, 39.6682],
  ] as [string, number, number][]).map(([name, lat, lon]) => ({ name, lat, lon })),
  ...AREAS.map((name, i) => {
    const own = REFERENCE.filter((r) => r[2] === i);
    return { name, lat: own.reduce((t, r) => t + r[0], 0) / own.length, lon: own.reduce((t, r) => t + r[1], 0) / own.length };
  }),
];

export function matchPlaces(text: string): Place[] {
  const q = text.trim().toLowerCase();
  if (q.length < 2) return [];
  const seen = new Set<string>();
  return PLACES.filter((p) => {
    const key = p.name.toLowerCase();
    if (!key.includes(q) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);
}

/** Only two shapes are trusted: round the clock, and readable clock times. Anything else is "not given". */
export function hoursWords(raw: string): string {
  const h = raw.trim();
  if (/24\s*(\/\s*7|h\b|hrs?\b|hours?\b)|^0?0[:.]00\s*(-|to)\s*(23[:.]59|24[:.]00|0?0[:.]00)$/i.test(h)) return "Listed as open 24 hours";
  if (h.length <= 160 && /\d{1,2}([:.]\d{2})?\s*(am|pm)?\s*(-|to)\s*\d{1,2}([:.]\d{2})?\s*(am|pm)?/i.test(h) && !/[{}\[\]<>]|null|undefined/i.test(h)) {
    return "Listed hours: " + h;
  }
  return "Opening hours not given";
}
