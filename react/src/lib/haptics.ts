// v10.148.0 (motion spec E/H) — a light haptic where the device has one (Android's WebView and Chrome implement
// the Vibration API; iOS and desktops ignore it). A haptic is not motion, so reduced motion keeps it.
export function tapHaptic(ms = 10): void {
  try { (navigator as Navigator & { vibrate?: (p: number) => boolean }).vibrate?.(ms); } catch { /* fault-ok: no vibration on this device */ }
}
