import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { count, day, weekOf } from '../when';

// ADM182-001..005 — admin v1.8.2 (review of the live console, 26 Dec 2026).
const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const pages = readdirSync(new URL('../../pages/', import.meta.url)).filter(f => f.endsWith('.tsx'));

describe('admin v1.8.2', () => {
  it('ADM182-001 · a date names its month, and no page writes one in the browser\'s own order', () => {
    expect(day(new Date(2026, 7, 4, 12).toISOString())).toBe('4 Aug 2026');
    expect(weekOf('2026-10-05')).toBe('5 Oct');
    for (const p of pages) expect(src(`pages/${p}`), p).not.toMatch(/toLocaleDateString\(\)/);
  });

  it('ADM182-002 · one of something is not "1 admins"', () => {
    expect([count(1, 'admin'), count(2, 'admin'), count(0, 'card'), count(1, 'entry', 'entries'), count(3, 'entry', 'entries')])
      .toEqual(['1 admin', '2 admins', '0 cards', '1 entry', '3 entries']);
    expect(src('pages/Audit.tsx')).toMatch(/n >= 200 \? 'Latest 200 entries'/);
  });

  it('ADM182-003 · the Dashboard draws whole numbers as bars, says when there are none, and has no empty cards', () => {
    const page = src('pages/Dashboard.tsx');
    expect(page).not.toMatch(/AreaChart|type="monotone"|KpiUnavailable|not wired/);
    expect(page.match(/<WeeklyBars /g)).toHaveLength(4);
    expect(page.match(/empty="/g)).toHaveLength(4);
    expect(page).toMatch(/where a customer recorded a transaction/);
  });

  it('ADM182-004 · AI Intelligence counts everyone who used Pip and is straight about the staff transcript', () => {
    const page = src('pages/Intelligence.tsx');
    expect(page).toMatch(/label="People who used Pip"\s+value=\{data\?\.people\}/);
    expect(page).toMatch(/never its words\. The one exception: staff can turn on a 30-day transcript of their own chats/);
    expect(src('lib/adminApi.ts')).toMatch(/people: d\.people \?\? d\.users \?\? 0/);   // the page may go live before its migration
  });

  it('ADM182-005 · Users names the date it shows, and Subscriptions names no old version', () => {
    expect(src('pages/Users.tsx')).toMatch(/<div>Last sign-in<\/div>/);
    expect(src('pages/Users.tsx')).not.toMatch(/Last seen/);
    expect(src('pages/Subscriptions.tsx')).not.toMatch(/admin v1\.1\.0|wired/);
  });
});
