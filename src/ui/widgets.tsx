// Small shared HUD widgets
import { TYRE_COLORS, TYRE_LETTER } from '../game/data';

export function TyreIcon({ compound, size = 20 }: { compound: string; size?: number }) {
  const c = TYRE_COLORS[compound] ?? '#888';
  const letter = TYRE_LETTER[compound] ?? '?';
  return (
    <span
      className="inline-flex items-center justify-center rounded-full font-bold shrink-0"
      style={{
        width: size, height: size, border: `2px solid ${c}`,
        color: c, fontSize: size * 0.5, background: 'rgba(0,0,0,0.55)',
      }}
      title={compound}
    >
      {letter}
    </span>
  );
}

export function Bar({ value, max = 100, color = '#e10600', height = 6 }: {
  value: number; max?: number; color?: string; height?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="w-full rounded-full overflow-hidden" style={{ height, background: 'rgba(255,255,255,0.1)' }}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, transition: 'width 0.3s' }} />
    </div>
  );
}

export function FlagBadge({ flag }: { flag: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    GREEN: { bg: '#00a651', text: '#fff', label: 'GREEN FLAG' },
    YELLOW: { bg: '#ffd12e', text: '#000', label: 'YELLOW FLAG' },
    VSC: { bg: '#ffd12e', text: '#000', label: 'VIRTUAL SC' },
    SC: { bg: '#ff8c00', text: '#000', label: 'SAFETY CAR' },
    RED: { bg: '#e10600', text: '#fff', label: 'RED FLAG' },
    CHECKERED: { bg: '#fff', text: '#000', label: '🏁 CHEQUERED' },
    NONE: { bg: '#333', text: '#aaa', label: 'WAITING' },
  };
  const f = map[flag] ?? map.NONE;
  const blink = flag === 'SC' || flag === 'RED' || flag === 'VSC';
  return (
    <span
      className={`font-display text-[10px] font-bold px-2 py-1 rounded ${blink ? 'pulse' : ''}`}
      style={{ background: f.bg, color: f.text, letterSpacing: '0.12em' }}
    >
      {f.label}
    </span>
  );
}

export function fmtRaceTime(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
