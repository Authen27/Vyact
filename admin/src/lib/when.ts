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

/** "4 Aug 2026" in the reader's zone. 8/4/2026 is April or August, depending on who reads it (v1.8.2). */
export function day(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

/** "5 Oct" for a date with no time ("2026-10-05"), the same in every zone. */
export function weekOf(date: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

/** "1 admin", "2 admins". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}
