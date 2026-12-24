import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInOAuth } from '../../lib/auth';
import { isCloudEnabled, sb } from '../../lib/supabase';
import { rememberNext, postAuthPath } from '../../lib/postAuth';
import { isNativeApp } from '../../lib/feedbackWidget';
import { expected } from '../../lib/faults';
import {
  GOOGLE_CLIENT_ID, completeGoogleCredential, gisDrawn, GIS_DRAW_LIMIT_MS, GIS_SETTLE_MS, googleButtonMode, idTokenSwitchOn, loadGis, makeNonce,
  shouldUseGoogleIdToken, type GoogleAccountsId,
} from '../../lib/googleIdToken';

// Primary Google sign-in CTA. Always rendered — provider misconfiguration
// surfaces as an inline error, not a missing button. signInOAuth redirects the
// browser to Google's consent screen, which returns to /auth/verified, where
// VerifiedAuth completes the session and routes to /dashboard. The Supabase
// Google provider + client ID/secret + redirect allowlist are configured in the
// Supabase dashboard (the secret lives only there, never in this repo).
// W8a (audit XC-PRV-09): `consentByContinuing` (the sign-in page) — Google can CREATE an account from
// there, so the button states the agreement and records it, like the sign-up checkbox.
export default function GoogleButton({ requireAgreement = false, agreed = true, next, consentByContinuing = false }: { requireAgreement?: boolean; agreed?: boolean; next?: string | null; consentByContinuing?: boolean } = {}) {
  const [busy, setBusy] = useState(false);
  const [oauthError, setOauthError] = useState('');
  // v10.155.1 — on the web, Google's own button (GIS ID token) so the account picker names vyact.app.
  // The redirect button below stays for the Android app, local-only builds, the kill switch, a script
  // that doesn't load, the sign-up page until Terms are ticked, and after a refused token.
  const navigate = useNavigate();
  const useGis = shouldUseGoogleIdToken({ cloud: isCloudEnabled(), enabled: idTokenSwitchOn(), clientId: GOOGLE_CLIENT_ID, native: isNativeApp() });
  const [gis, setGis] = useState<GoogleAccountsId | null>(null);
  const [gisFailed, setGisFailed] = useState(false);
  // Google's button is shown only once it has finished drawing itself (v10.157.2): until then ours stands in the same place.
  const [gisShown, setGisShown] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ requireAgreement, next, consentByContinuing });
  propsRef.current = { requireAgreement, next, consentByContinuing };
  const mode = googleButtonMode({ gisReady: !!gis, failed: gisFailed, requireAgreement, agreed });
  const showGis = mode === 'gis' && gisShown;

  useEffect(() => {
    if (!useGis) return;
    let cancelled = false;
    loadGis().then(id => { if (!cancelled) setGis(id); }, e => {
      expected(e, 'auth:gis-load');
      if (!cancelled) setGisFailed(true);
    });
    return () => { cancelled = true; };
  }, [useGis]);

  useEffect(() => {
    const slot = slotRef.current;
    if (mode !== 'gis' || !gis || !slot) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const { raw, hashed } = await makeNonce();
      if (cancelled) return;
      gis.initialize({
        client_id: GOOGLE_CLIENT_ID, nonce: hashed, use_fedcm_for_prompt: true, ux_mode: 'popup',
        callback: ({ credential }) => { void finishWithGoogle(credential, raw); },
      });
      slot.replaceChildren();
      gis.renderButton(slot, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular',
        logo_alignment: 'center', width: Math.max(200, Math.min(400, slot.clientWidth || 400)),
      });
      const started = Date.now();
      const showWhenDrawn = () => {
        if (cancelled) return;
        if (gisDrawn(slot) || Date.now() - started > GIS_DRAW_LIMIT_MS) timer = setTimeout(() => setGisShown(true), GIS_SETTLE_MS);
        else timer = setTimeout(showWhenDrawn, 50);
      };
      showWhenDrawn();
    })().catch(e => { expected(e, 'auth:gis-render'); if (!cancelled) setGisFailed(true); });
    return () => { cancelled = true; clearTimeout(timer); setGisShown(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- finishWithGoogle reads the latest props from propsRef
  }, [mode, gis]);

  async function finishWithGoogle(credential: string, rawNonce: string) {
    setBusy(true);
    setOauthError('');
    try {
      await completeGoogleCredential({
        credential, rawNonce, auth: sb().auth,
        // The same two steps as the redirect flow below, so AuthGate records the agreement and the
        // landing matches /auth/verified (VerifiedAuth: postAuthPath() — invite, remembered next, dashboard).
        prepare: () => {
          const p = propsRef.current;
          if (p.requireAgreement || p.consentByContinuing) sessionStorage.setItem('pending_policy_accept', '1');
          rememberNext(p.next);
        },
        complete: () => navigate(postAuthPath(), { replace: true }),
      });
    } catch (e) {
      expected(e, 'auth:google-id-token');
      setOauthError('Google sign-in didn’t finish. Please try the button again.');
      setGisFailed(true);   // back to the redirect button — never stuck
      setBusy(false);
    }
  }

  async function go() {
    // Local-only build (no Supabase): there is no Google sign-in to start. Say so plainly —
    // the raw "Cloud is not enabled" developer error used to fill the sign-in card here.
    if (!isCloudEnabled()) {
      setOauthError('Google sign-in coming soon — use email for now');
      return;
    }
    if (requireAgreement && !agreed) {
      setOauthError('Please accept the Terms of Service and Privacy Policy to continue');
      return;
    }
    setBusy(true);
    setOauthError('');
    try {
      // Consumed by AuthGate on session hydration to record ToS/Privacy acceptance —
      // OAuth redirects away from this page, so we can't write it here directly.
      if (requireAgreement || consentByContinuing) sessionStorage.setItem('pending_policy_accept', '1');
      // v10.49.0 (#20) — Google returns to /auth/verified; land them where the link meant.
      rememberNext(next);
      await signInOAuth('google');   // redirects away on success
      // If we reach here the redirect didn't fire — treat as an error.
      setBusy(false);
    } catch (e) {
      setOauthError(
        (e as Error).message.includes('provider')
          ? 'Google sign-in is not configured yet. Please use email below.'
          : (e as Error).message
      );
      setBusy(false);
    }
  }

  return (
    <div className="w-full">
      {/* v10.157.2 — one 44px box, whichever button is in it, so nothing below moves. Google draws its button in two
          passes (its box grows to 80px in between) and its first clicks are dropped, so it gets ready out of sight
          while ours keeps working, and is swapped in after that. Ours has
          the size and colours of Google's, so the swap doesn't show. `colorScheme: light` is needed on Google's: its
          frame is a light page, and in a dark one the browser paints an opaque white block behind it. Never clip it
          (overflow): lifting a clip counts as moving the frame, and its next clicks are dropped. */}
      <div className="relative h-11" data-testid="google-signin">
        {!showGis && (
          <button
            type="button"
            onClick={go}
            disabled={busy}
            className="absolute inset-x-0 top-0.5 mx-auto h-10 w-full max-w-[400px] flex items-center justify-center gap-2 rounded-[4px] border text-[14px] font-medium transition-opacity disabled:opacity-60"
            style={{ background: '#FFFFFF', borderColor: '#DADCE0', color: '#3C4043' }}
          >
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8a12 12 0 1 1 0-24c3.1 0 5.9 1.2 8 3.1l5.7-5.7A20 20 0 1 0 24 44a20 20 0 0 0 19.6-23.5z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7A20 20 0 0 0 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 24 36c-5.2 0-9.6-3.3-11.2-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C39.9 36 44 30.6 44 24c0-1.2-.1-2.4-.4-3.5z"/>
          </svg>
            {busy ? 'Redirecting…' : 'Continue with Google'}
          </button>
        )}
        {mode === 'gis' && (
          <div
            ref={slotRef}
            className={`absolute inset-0 flex justify-center ${showGis ? '' : 'opacity-0 pointer-events-none'}`}
            style={{ colorScheme: 'light' }}
            inert={!showGis}
            data-testid="google-gis-button"
          />
        )}
      </div>
      {showGis && busy && <p className="text-ink-dim text-meta text-center mt-2">Signing you in…</p>}
      {consentByContinuing && (
        <p className="text-ink-dim text-meta text-center mt-2">
          By continuing with Google you confirm you are 18 or older and agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.
        </p>
      )}
      {oauthError && (
        <p className="text-terra text-small text-center mt-2">{oauthError}</p>
      )}
    </div>
  );
}
