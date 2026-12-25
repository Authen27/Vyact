// Admin v1.8.0 — times in the reader's own zone. The lists showed UTC without saying so, 5½ hours off in India.

/** "2026-12-25 15:04:05" in the reader's time zone. */
export function localTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** The reader's zone as an offset, e.g. "GMT+5:30". */
export function zoneLabel(at = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', { timeZoneName: 'shortOffset' }).formatToParts(at).find(x => x.type === 'timeZoneName')?.value ?? 'local time';
}
