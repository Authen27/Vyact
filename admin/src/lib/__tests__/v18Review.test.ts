import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { activityActorLabel } from '../auditLabels';
import { publicUrl } from '../contentApi';
import { localTime, zoneLabel } from '../when';

// ADM18-001..005 — admin v1.8.0 (review of the live console, 25 Dec 2026).
const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

describe('admin v1.8.0', () => {
  it('ADM18-001 · the top search box is shown only where a list reads it, and starts empty on each page', () => {
    const layout = src('components/Layout.tsx');
    const hinted = [...layout.slice(layout.indexOf('const SEARCH_HINT'), layout.indexOf('export default')).matchAll(/^ {2}(\w+): '/gm)].map(m => m[1]);
    const pages: Record<string, string> = { users: 'Users', households: 'Households', content: 'Content', audit: 'Audit', dashboard: 'Dashboard',
      subscriptions: 'Subscriptions', health: 'Health', intelligence: 'Intelligence', settings: 'Settings', help: 'Help' };
    const reads = Object.entries(pages).filter(([, file]) => /useAdminStore\(s => s\.query\)/.test(src(`pages/${file}.tsx`))).map(([p]) => p);
    expect(hinted.sort()).toEqual(reads.sort());
    expect(layout).toMatch(/useEffect\(\(\) => \{ setQuery\(''\); \}, \[pathname, setQuery\]\)/);
  });

  it('ADM18-002 · the household types on the page add up: Personal has its card', () => {
    const page = src('pages/Households.tsx');
    for (const t of ['Personal', 'Couple', 'Family', 'Business']) expect(page).toContain(`<Metric label="${t}"`);
    expect(page).toMatch(/h\.staff_only && \(/);
  });

  it('ADM18-003 · Health names the column for what it shows', () => {
    expect(src('pages/Health.tsx')).toMatch(/<div>Status<\/div><div>Last result<\/div>/);
    expect(src('pages/Health.tsx')).not.toMatch(/>Problem</);
  });

  it('ADM18-004 · the Audit Log says "You" for your own entries, keeps a customer an id, and names its time zone', () => {
    expect(activityActorLabel('12345678-aaaa', '12345678-aaaa')).toBe('You');
    expect(activityActorLabel('12345678-aaaa', 'other')).toBe('12345678…');
    expect(activityActorLabel(null, undefined)).toBe('Vyact (automatic)');
    const d = new Date(2026, 11, 5, 9, 7, 3);
    expect(localTime(d.toISOString())).toBe('2026-12-05 09:07:03');
    expect(zoneLabel()).toMatch(/^(GMT|UTC|BST)/);
    for (const page of ['Audit', 'Health']) {
      expect(src(`pages/${page}.tsx`), page).toMatch(/times in \{zoneLabel\(\)\}/);
      expect(src(`pages/${page}.tsx`), page).not.toMatch(/replace\('T', ' '\)/);
    }
  });

  it('ADM18-005 · the eye opens the public lesson, or the source of an external item, and nothing for a draft', () => {
    const a = { status: 'published', format: 'card', slug: 'plan-the-month', sourceUrl: undefined } as const;
    expect(publicUrl(a)).toBe('https://vyact.app/learn/plan-the-month');
    expect(publicUrl({ ...a, format: 'external', sourceUrl: 'https://example.com/x' })).toBe('https://example.com/x');
    expect(publicUrl({ ...a, format: 'article' })).toBeNull();
    expect(publicUrl({ ...a, status: 'draft' })).toBeNull();
    expect(src('pages/Content.tsx')).not.toContain('/insights/${');
  });

  // v1.8.1 (owner, 25 Dec 2026): the admin signs in with an email and password only.
  it('ADM181-001 · no Google sign-in: not on the page, in the auth code, from the address bar, or in Help and Settings', () => {
    const gate = src('components/AuthGate.tsx');
    expect(gate).toMatch(/type="password"/);
    for (const file of ['components/AuthGate.tsx', 'lib/auth.ts', 'pages/Settings.tsx']) {
      expect(src(file), file).not.toMatch(/signInWithOAuth|signInWithGoogle|(continue|sign in) with google/i);
    }
    // Help still tells staff that a customer can use Google on vyact.app; staff access itself is by password.
    const access = src('pages/Help.tsx').match(/How do I get admin access\?[\s\S]*?\},/)![0];
    expect(access).toMatch(/Sign in with your Vyact email and password/);
    expect(access).not.toMatch(/sign in with google/i);
    expect(src('lib/supabase.ts')).toMatch(/detectSessionInUrl: false/);
  });
});
