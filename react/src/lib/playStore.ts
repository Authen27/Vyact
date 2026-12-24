// Vyact — Google Play hooks (v10.49.0, marketing #30/#31). The web banner is inert while FEATURES.playStore.live is
// false; the in-app rating prompt has its own switch, reviewPrompt (v10.157.1).
import { FEATURES } from '../config/features';
import { platform } from './analytics';

/** The listing, tagged so installs from the web banner show up in Play Console as such. */
export function playStoreUrl(source: string): string {
  const { packageId } = FEATURES.playStore;
  return `https://play.google.com/store/apps/details?id=${packageId}&referrer=${encodeURIComponent(`utm_source=${source}&utm_medium=web`)}`;
}

/** #31 — an Android BROWSER (not the app, not an installed PWA) should get the store listing. */
export function shouldOfferPlayStore(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  return FEATURES.playStore.live && /Android/i.test(ua) && platform() === 'web';
}

const ASKED_KEY = 'vy_play_review_asked';

/** A good moment to ask: the household's Nth entry, or a month that closed with money kept. */
export type ReviewMoment = { kind: 'entry'; count: number } | { kind: 'month-closed'; kept: number };

interface ReviewPlugin { requestReview: () => Promise<void> }

/** The Android project may carry either plugin: @capacitor-community (InAppReview) or @capawesome (AppReview). */
function reviewPlugin(): ReviewPlugin | undefined {
  const plugins = (window as unknown as { Capacitor?: { Plugins?: { InAppReview?: ReviewPlugin; AppReview?: ReviewPlugin } } })
    .Capacitor?.Plugins;
  return plugins?.InAppReview ?? plugins?.AppReview;
}

/**
 * #30 — ask for a Play rating at a good moment, inside the Android app only, at most once every reviewEveryDays on
 * this device. Google's rule: never ask an opinion first ("Do you like Vyact?"), so what triggers it is what
 * happened, never an answer. Play decides whether to show the sheet (it rate-limits); without a plugin this does nothing.
 */
export async function maybeAskForReview(moment: ReviewMoment, now: number = Date.now()): Promise<boolean> {
  try {
    const { reviewPrompt, reviewAfterEntries, reviewEveryDays } = FEATURES.playStore;
    if (!reviewPrompt || platform() !== 'android-app') return false;
    if (moment.kind === 'entry' ? moment.count !== reviewAfterEntries : moment.kept <= 0) return false;
    const last = Date.parse(localStorage.getItem(ASKED_KEY) ?? '');
    if (Number.isFinite(last) && now - last < reviewEveryDays * 86_400_000) return false;
    const plugin = reviewPlugin();
    if (!plugin) return false;
    localStorage.setItem(ASKED_KEY, new Date(now).toISOString());
    await plugin.requestReview();
    return true;
  } catch {
    return false;   // a rating prompt must never interrupt logging
  }
}
