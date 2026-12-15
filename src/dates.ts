// Dates « AAAA-MM-JJ » pour la question « Estimation date » : écart en jours (calendrier grégorien, années de 1 à 9999
// sans les pièges de Date.UTC sur les années < 100) et affichage en français.

const RE = /^(\d{1,4})-(\d{2})-(\d{2})$/;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function parseDate(s: unknown): { y: number; m: number; d: number } | null {
  const r = typeof s === 'string' ? RE.exec(s) : null;
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export const daysInMonth = (y: number, m: number) => [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/** Numéro du jour (jours depuis le 1er janvier 1970), algorithme « days from civil ». */
export function dayNumber(s: unknown): number | null {
  const p = parseDate(s);
  if (!p) return null;
  const y = p.y - (p.m <= 2 ? 1 : 0);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (p.m + (p.m > 2 ? -3 : 9)) + 2) / 5) + p.d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Écart en jours entre deux dates (null si l'une est invalide). */
export function daysBetween(a: unknown, b: unknown): number | null {
  const x = dayNumber(a), y = dayNumber(b);
  return x === null || y === null ? null : Math.abs(x - y);
}

export const toIso = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export function todayIso() {
  const t = new Date();
  return toIso(t.getFullYear(), t.getMonth() + 1, t.getDate());
}

/** Décale d'un nombre d'années (le 29 février devient le 28 si besoin). */
export function addYears(s: string, k: number): string {
  const p = parseDate(s);
  if (!p) return s;
  const y = Math.min(9999, Math.max(1, p.y + k));
  return toIso(y, p.m, Math.min(p.d, daysInMonth(y, p.m)));
}

/** « 14 juillet 1789 » (« 1er » pour le premier du mois). */
export function formatDate(s: unknown): string {
  const p = parseDate(s);
  if (!p) return '—';
  return `${p.d === 1 ? '1er' : p.d} ${MONTHS[p.m - 1]} ${p.y}`;
}

/** « pile ! », « à 3 jours », « à 5 mois », « à 12 ans ». */
export function formatGap(days: number): string {
  if (days === 0) return 'pile !';
  if (days < 60) return `à ${days} jour${days > 1 ? 's' : ''}`;
  if (days < 730) return `à ${Math.round(days / 30.44)} mois`;
  return `à ${Math.round(days / 365.25)} ans`;
}

/** Durées proposées dans l'éditeur (en jours). */
export const DATE_MARGINS: [number, string][] = [[0, 'Le jour exact'], [1, '± 1 jour'], [3, '± 3 jours'], [7, '± 1 semaine'], [31, '± 1 mois'], [366, '± 1 an']];
export const DATE_ZERO_AT: [number, string][] = [[7, '1 semaine'], [31, '1 mois'], [92, '3 mois'], [366, '1 an'], [1827, '5 ans'], [3653, '10 ans'], [18263, '50 ans'], [36525, '100 ans']];
