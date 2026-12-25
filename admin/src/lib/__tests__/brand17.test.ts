// Admin v1.7.0 — the console wears Vyact's brand, and says only what is true.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(__dirname, '../../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const sources = (dir: string): string[] => readdirSync(join(root, dir)).flatMap(f => {
  const p = `${dir}/${f}`;
  if (statSync(join(root, p)).isDirectory()) return f === '__tests__' ? [] : sources(p);
  return /\.(tsx?|css)$/.test(f) ? [p] : [];
});

/** One theme's tokens from admin/src/index.css, as sRGB. */
function theme(selector: string): Record<string, number[]> {
  const block = read('admin/src/index.css').split(`  ${selector} {`)[1].split('\n  }')[0];
  return Object.fromEntries([...block.matchAll(/--([\w-]+): ([\d.]+) ([\d.]+)% ([\d.]+)%;/g)].map(([, name, h, s, l]) => {
    const S = +s / 100, L = +l / 100, a = S * Math.min(L, 1 - L);
    return [name, [0, 8, 4].map(n => { const k = (n + +h / 30) % 12; return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); })];
  }));
}
const over = (top: number[], alpha: number, under: number[]) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));
const lum = (c: number[]) => { const [r, g, b] = c.map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe('Admin v1.7.0 · brand and facts', () => {
  it("ADM-BRAND-001 · the mark and the tab icon are the consumer app's own", () => {
    expect(read('admin/src/lib/vyactMarkPaths.ts')).toBe(read('react/src/lib/vyactMarkPaths.ts'));
    expect(read('admin/public/favicon.svg')).toBe(read('react/public/favicon.svg'));
    for (const icon of ['apple-touch-icon.png', 'icon-512.png']) {
      expect(readFileSync(join(root, 'admin/public', icon)).equals(readFileSync(join(root, 'react/public/icons', icon))), icon).toBe(true);
    }
    // Drawn in the sidebar and the phone menu, on sign-in and on the session check.
    expect(read('admin/src/components/Layout.tsx').match(/<Brand /g)).toHaveLength(2);
    expect(read('admin/src/components/AuthGate.tsx').match(/<Brand stacked /g)).toHaveLength(2);
  });

  it('ADM-BRAND-002 · nothing of the old theme or the old face is left', () => {
    for (const f of [...sources('admin/src'), 'admin/index.html']) {
      expect(read(f), f).not.toMatch(/(text|bg|border|--)-?claude|Source.Serif|display-serif|ff-logo-grad|#D97757|#FAF9F5/i);
    }
  });

  it('ADM-BRAND-003 · words read at 4.5:1 or better in both themes, on cards, wells, the canvas and their own tints', () => {
    for (const selector of [':root', '.dark']) {
      const t = theme(selector);
      for (const ink of ['ink', 'ink-mid', 'ink-dim', 'accent-text', 'positive', 'warn', 'danger', 'info', 'fore']) {
        for (const ground of ['surface', 'elev', 'bg']) {
          if (ink === 'fore' && ground !== 'surface') continue;   // only ever a tag on a card
          expect(contrast(t[ink], t[ground]), `${selector} ${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(t['accent-ink'], t['accent-fill']), `${selector} button`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t['accent-text'], over(t.accent, 0.15, t.surface)), `${selector} accent tag`).toBeGreaterThanOrEqual(4.5);
      for (const tone of ['positive', 'warn', 'info']) {
        expect(contrast(t[tone], over(t[tone], 0.15, t.surface)), `${selector} ${tone} tag`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('ADM-FACT-001 · Settings and Help say whether crashes are reported, as the live app is built', () => {
    const on = /^VITE_SENTRY_DSN=\S/m.test(read('react/.env.production'));
    // When the key is added, this fails until both pages say so.
    expect(/label="Not set up"/.test(read('admin/src/pages/Settings.tsx'))).toBe(!on);
    expect(/not set up for the live app yet/.test(read('admin/src/pages/Help.tsx'))).toBe(!on);
  });

  it('ADM-FACT-002 · no retired claims: SES, password-only sign-in, statuses and pills that never existed', () => {
    const settings = read('admin/src/pages/Settings.tsx');
    expect(settings).not.toMatch(/SES|password-only|PostHog|Intercom|Webhook/);
    expect(settings).toContain('support@vyact.app');
    expect(read('admin/src/pages/Help.tsx')).not.toMatch(/churned|Verification pending|same email\/password|deployment ID from the footer/);
    expect(read('admin/src/pages/Subscriptions.tsx')).toContain('`${r.currency} ${r.monthly_amount.toLocaleString()}`');
    // The lines on the dashboard are named for what they count (v1.8.0: real use, not the latest sign-in).
    const dash = read('admin/src/pages/Dashboard.tsx');
    expect(dash).toMatch(/Active households, by week/);
    expect(dash).toMatch(/dataKey="households" name="Active households"/);
    expect(dash).toMatch(/title="Active people, by week"/);
    expect(dash).not.toMatch(/signed in/i);
  });

  it('ADM-SHELL-001 · v1.7.1: the sidebar stays put, the role menu closes, and a tier change never ends on a 403', () => {
    const layout = read('admin/src/components/Layout.tsx');
    // The shell is the window's height and only the page scrolls; min-h-screen let the sidebar grow with the page.
    expect(layout).toMatch(/<div className="h-dvh flex overflow-hidden">/);
    expect(layout).not.toMatch(/min-h-screen/);
    expect(layout).toMatch(/ref=\{page\} className="flex-1 min-h-0 overflow-y-auto"/);
    expect(layout).toMatch(/page\.current\?\.scrollTo\(0, 0\); \}, \[pathname\]/);
    expect(layout).toMatch(/e\.key === 'Escape'\) setRoleMenuOpen\(false\)/);
    expect(layout).toMatch(/!roleMenu\.current\?\.contains\(e\.target as Node\)\) setRoleMenuOpen\(false\)/);
    expect(layout).toMatch(/!canAccessPage\(next, here\.page\)\) navigate\(homePath\(next\)\)/);
  });

  it('ADM-PHONE-001 · every list row stacks on a phone and names each value', () => {
    for (const page of ['Users', 'Audit', 'Health', 'Content', 'Subscriptions']) {
      const src = read(`admin/src/pages/${page}.tsx`);
      for (const [cls] of src.matchAll(/[^"`]*grid-cols-\[[^\]]*fr_[^\]]*\] gap-3 px-4[^"`]*/g)) {
        expect(cls, page).toMatch(/hidden md:grid|grid-cols-2 md:grid-cols-\[/);
      }
      expect(src.match(/data-label=/g)?.length ?? 0, page).toBeGreaterThanOrEqual(3);
    }
  });
});
