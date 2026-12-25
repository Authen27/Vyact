// The Vyact mark: what it shows in each state, and the installed app's launch screen.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import VyactMark, { strokeProgress } from '../../components/layout/VyactMark';
import { BOOT_CSS, HOLD_MS, withBootMark } from '../../../scripts/bootMark.mjs';
import { FULL, SMALL } from '../vyactMarkPaths';
import { vyactMark } from '../../../api/_mark.js';

const offsets = (html: string) => [...html.matchAll(/stroke-dashoffset="([\d.]+)"/g)].map(m => Number(m[1]));

describe('VyactMark', () => {
  it('VMK-001 at rest it is the plain mark: no masks, no motion', () => {
    const html = renderToStaticMarkup(<VyactMark size={48} />);
    expect(html).not.toContain('<mask');
    expect(html).not.toContain('data-motion');
    expect(html.match(/vy-mark-stroke/g)).toHaveLength(4);
  });
  it('VMK-002 under 32px it uses the heavier three-stroke cut', () => {
    expect(renderToStaticMarkup(<VyactMark size={20} />).match(/vy-mark-stroke/g)).toHaveLength(3);
  });
  it('VMK-003 progress draws nothing at 0 and everything at 1, and wins over motion', () => {
    expect(offsets(renderToStaticMarkup(<VyactMark size={20} progress={0} />))).toEqual([1.12, 1.12, 1.12]);
    const full = renderToStaticMarkup(<VyactMark size={20} progress={1} motion="busy" />);
    expect(offsets(full)).toEqual([0, 0, 0]);
    expect(full).not.toContain('data-motion');
  });
  it('VMK-004 strokes start in turn, never go backwards and stay within 0–1', () => {
    for (let i = 0; i < 4; i++) {
      let last = 0;
      for (let p = -0.2; p <= 1.4; p += 0.05) {
        const v = strokeProgress(p, i, 4);
        expect(v).toBeGreaterThanOrEqual(last);
        expect(v).toBeLessThanOrEqual(1);
        last = v;
      }
      expect(strokeProgress(1, i, 4)).toBeCloseTo(1);
    }
    expect(strokeProgress(0.3, 0, 4)).toBeGreaterThan(strokeProgress(0.3, 3, 4));
  });
  it('VMK-005 every keyframe animation is behind prefers-reduced-motion', () => {
    const css = readFileSync('src/index.css', 'utf8');
    const block = css.slice(css.indexOf('/* ── The Vyact mark'), css.indexOf('/* ── Pip composer'));
    const open = block.indexOf('@media (prefers-reduced-motion: no-preference) {');
    const close = block.indexOf('\n}\n', open);
    expect(open).toBeGreaterThan(0);
    expect((block.slice(0, open) + block.slice(close)).match(/animation:/g)).toBeNull();
    expect(BOOT_CSS.indexOf('animation:')).toBeGreaterThan(BOOT_CSS.indexOf('prefers-reduced-motion:no-preference'));
  });
});

describe('where the mark and Pip stand', () => {
  it('VMK-008 the server-rendered pages draw the same shapes as the app', () => {
    for (const s of FULL.strokes) expect(vyactMark(32)).toContain(`d="${s.d}"`);
    for (const s of SMALL.strokes) expect(vyactMark(30)).toContain(`d="${s.d}"`);
  });
  it('VMK-009 Pip keeps his own page: the phone header and the page title show him there', () => {
    expect(readFileSync('src/components/layout/MobileHeader.tsx', 'utf8')).toMatch(/standalone \? <Pip size=\{30\} \/> : <VyactMark size=\{30\} \/>/);
    expect(readFileSync('src/pages/Chat.tsx', 'utf8')).toMatch(/<Pip size=\{28\} \/> Pip/);
  });
});

describe('launch screen', () => {
  const page = '<body><div id="root"></div></body>';
  it('VMK-006 sits beside an empty #root and shows only in the installed app', () => {
    const html = withBootMark(page);
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain(FULL.strokes[3].d);
    expect(BOOT_CSS).toMatch(/^#vyact-boot\{display:none\}@media \(display-mode:standalone\)/);
  });
  it('VMK-010 the colour ends within 1.3 s, and a ready app waits 0.7 s at most', () => {
    const [, run, first, step] = /\.vb-beam\{animation:vb-grow ([.\d]+)s cubic-bezier\([^)]*\) calc\(([.\d]+)s \+ var\(--i\)\*([.\d]+)s\)/.exec(BOOT_CSS)!.map(Number);
    const html = withBootMark(page);
    expect(html.match(/class="vb-beam"/g)).toHaveLength(4);
    expect(run + first + 3 * step).toBeLessThanOrEqual(1.3);
    expect(HOLD_MS).toBe(700);
    expect(html).toContain(`setTimeout(f,${HOLD_MS})`);
    expect(html).toContain('setTimeout(drop,8000)');
  });
  it('VMK-012 all but the opening moves by transform or opacity alone, and an empty first render does not open it', () => {
    const grow = /@keyframes vb-grow\{from\{transform:translateY\((\d+)%\)\}\}@keyframes vb-hold\{from\{transform:translateY\(-(\d+)%\)\}\}/.exec(BOOT_CSS)!;
    expect(grow[1]).toBe(grow[2]);
    expect(BOOT_CSS).not.toMatch(/clip-path|stroke-dash/);
    const names = [...BOOT_CSS.matchAll(/@keyframes (vb-[a-z]+)\{((?:[^{}]*\{[^}]*\})+)\}/g)].filter(m => m[1] !== 'vb-open');
    expect(names.length).toBeGreaterThanOrEqual(8);
    for (const [, name, body] of names) expect(body.match(/[a-z-]+(?=:)/g)!.filter(p => p !== 'transform' && p !== 'opacity'), name).toEqual([]);
    expect(withBootMark(page)).toContain("getElementsByTagName('*').length>20");
  });
  it('VMK-011 Android paints the installed app\'s splash in the launch screen\'s colour', () => {
    const canvas = /background:(#[0-9A-F]{6})/.exec(BOOT_CSS)![1];
    expect(readFileSync('vite.config.ts', 'utf8')).toContain(`background_color: '${canvas}'`);
  });
  it('VMK-007 leaves a page that already has one alone, and refuses a page without #root', () => {
    const android = '<div id="vyact-boot"></div><div id="root"></div>';
    expect(withBootMark(android)).toBe(android);
    expect(() => withBootMark('<body></body>')).toThrow(/#root/);
  });
});
