// The Vyact mark and name, as the consumer app draws them (v1.7.0). The shapes are its own file, copied:
// src/lib/vyactMarkPaths.ts; a test keeps the two the same.
import { FULL, SMALL } from '../lib/vyactMarkPaths';

export function VyactMark({ size = 32 }: { size?: number }) {
  const cut = size < 32 ? SMALL : FULL;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden className="shrink-0">
      {cut.strokes.map(s => <path key={s.line} d={s.d} fill="currentColor" />)}
      <circle cx={cut.dot[0]} cy={cut.dot[1]} r={cut.dot[2]} fill="hsl(var(--accent))" />
    </svg>
  );
}

/** The mark beside the name (sidebar, menu), or above it when `stacked` (sign-in, session check). */
export default function Brand({ sub, stacked = false }: { sub: string; stacked?: boolean }) {
  return (
    <div className={`text-ink ${stacked ? 'flex flex-col items-center gap-2' : 'flex items-center gap-2.5'}`}>
      <VyactMark size={stacked ? 48 : 32} />
      <div className={stacked ? 'text-center' : ''}>
        <div className={`font-display font-bold tracking-[-0.01em] leading-none ${stacked ? 'text-3xl' : 'text-xl'}`}>Vyact</div>
        <div className={`font-mono tracking-[0.16em] uppercase text-ink-dim mt-1.5 ${stacked ? 'text-[0.6rem]' : 'text-[0.55rem]'}`}>{sub}</div>
      </div>
    </div>
  );
}
