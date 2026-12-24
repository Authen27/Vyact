// v10.157.1 — the in-app Play rating prompt: Android app only, at a good moment, at most once every 120 days.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEATURES } from '../../config/features';
import { maybeAskForReview, shouldOfferPlayStore } from '../playStore';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 24);
const TENTH = { kind: 'entry', count: 10 } as const;
const requestReview = vi.fn(async () => {});
const store = new Map<string, string>();

function app(plugins: Record<string, unknown>, native = true) {
  vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => native, Plugins: plugins }, navigator: {} });
}

beforeEach(() => {
  requestReview.mockReset();
  requestReview.mockResolvedValue(undefined);
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  app({ InAppReview: { requestReview } });
});
afterEach(() => vi.unstubAllGlobals());

describe('Play rating prompt', () => {
  it('REV-001 · asks at the 10th entry, and at no other count', async () => {
    expect(await maybeAskForReview({ kind: 'entry', count: 9 }, NOW)).toBe(false);
    expect(await maybeAskForReview({ kind: 'entry', count: 11 }, NOW)).toBe(false);
    expect(await maybeAskForReview(TENTH, NOW)).toBe(true);
    expect(requestReview).toHaveBeenCalledTimes(1);
  });

  it('REV-002 · asks after a month that kept money, never after one that broke even or went over', async () => {
    expect(await maybeAskForReview({ kind: 'month-closed', kept: -40 }, NOW)).toBe(false);
    expect(await maybeAskForReview({ kind: 'month-closed', kept: 0 }, NOW)).toBe(false);
    expect(await maybeAskForReview({ kind: 'month-closed', kept: 640 }, NOW)).toBe(true);
  });

  it('REV-003 · waits 120 days between asks, whichever moment comes next', async () => {
    expect(await maybeAskForReview(TENTH, NOW)).toBe(true);
    expect(await maybeAskForReview({ kind: 'month-closed', kept: 640 }, NOW + 119 * DAY)).toBe(false);
    expect(await maybeAskForReview({ kind: 'month-closed', kept: 640 }, NOW + 120 * DAY)).toBe(true);
    expect(requestReview).toHaveBeenCalledTimes(2);
  });

  it('REV-004 · works with either plugin; without one it does nothing and does not use up the ask', async () => {
    app({});
    expect(await maybeAskForReview(TENTH, NOW)).toBe(false);
    expect(store.size).toBe(0);
    app({ AppReview: { requestReview } });
    expect(await maybeAskForReview(TENTH, NOW)).toBe(true);
  });

  it('REV-005 · never on the web, and a plugin error never reaches the person', async () => {
    app({ InAppReview: { requestReview } }, false);
    expect(await maybeAskForReview(TENTH, NOW)).toBe(false);
    app({ InAppReview: { requestReview: async () => { throw new Error('Play unavailable'); } } });
    expect(await maybeAskForReview(TENTH, NOW)).toBe(false);
  });

  it('REV-006 · the prompt is on while the public Play banner stays off', () => {
    expect(FEATURES.playStore.reviewPrompt).toBe(true);
    expect(FEATURES.playStore.live).toBe(false);
    expect(shouldOfferPlayStore('Mozilla/5.0 (Linux; Android 15)')).toBe(false);
  });
});
