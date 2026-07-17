// Broadcast-style race HUD overlay
import type { HUDSnapshot } from '../game/raceScene';
import { CAMERA_MODES, WEATHER_OPTIONS } from '../game/data';
import type { CameraModeId } from '../game/data';
import { TyreIcon, Bar, FlagBadge, fmtRaceTime } from './widgets';
import { TrackMap, MiniRadar } from './TrackMap';
import { fmtTime } from '../game/simulation';

interface HUDProps {
  snap: HUDSnapshot | null;
  outline: { x: number; y: number }[];
  camMode: CameraModeId;
  onCamMode: (m: CameraModeId) => void;
  onFocus: (id: string) => void;
  onTimeScale: (s: number) => void;
  onQuality: (q: 'high' | 'medium' | 'low') => void;
  onExit: () => void;
}

export default function HUD(p: HUDProps) {
  const s = p.snap;
  if (!s) return null;
  const weatherMeta = WEATHER_OPTIONS.find(w => w.id === s.weather.type);

  return (
    <div className="absolute inset-0 pointer-events-none select-none text-white">
      {/* ============ TOP BAR ============ */}
      <div className="absolute top-0 left-0 right-0 flex items-start justify-between px-4 pt-3 gap-3">
        {/* left: flag + messages */}
        <div className="flex flex-col gap-2 w-72">
          <div className="flex items-center gap-2">
            <FlagBadge flag={s.flag} />
            {s.status === 'lights' && (
              <div className="flex gap-1.5 hud-panel px-2 py-1.5">
                {[0, 1, 2, 3, 4].map(i => (
                  <span key={i} className="w-3.5 h-3.5 rounded-full"
                    style={{ background: i < s.lightsCount ? '#ff2020' : '#3a0d0d', boxShadow: i < s.lightsCount ? '0 0 8px #ff2020' : 'none' }} />
                ))}
              </div>
            )}
            {s.status === 'prestart' && <span className="hud-panel px-2 py-1 text-xs font-semibold text-gray-300">FORMING GRID…</span>}
          </div>
          <div className="flex flex-col gap-1 overflow-hidden max-h-[72px]">
            {s.messages.slice(-2).reverse().map(m => (
              <div key={m.id} className="msg-in hud-panel px-2.5 py-1 text-[12px] leading-tight"
                style={{
                  borderLeft: `3px solid ${m.kind === 'incident' ? '#e10600' : m.kind === 'overtake' ? '#39b54a' : m.kind === 'pit' ? '#ffd12e' : m.kind === 'flag' ? '#ff8c00' : '#4d9fff'}`,
                }}>
                {m.text}
              </div>
            ))}
          </div>
        </div>

        {/* center: lap counter + timer */}
        <div className="hud-panel px-6 py-2 text-center min-w-[210px]">
          <div className="font-display font-black text-3xl leading-none tracking-wider">
            LAP <span style={{ color: '#e10600' }}>{s.leaderLap}</span>
            <span className="text-gray-400 text-xl">/{s.laps}</span>
          </div>
          <div className="font-display text-sm text-gray-300 mt-1 tracking-widest">{fmtRaceTime(s.time)}</div>
          {s.fastestLap && (
            <div className="text-[11px] mt-1 font-semibold" style={{ color: '#c26bff' }}>
              🟣 FL {s.fastestLap.name.split(' ').slice(-1)[0]} — {fmtTime(s.fastestLap.time)}
            </div>
          )}
          <div className="flex gap-2 justify-center mt-1 text-[10px] text-gray-400 font-semibold">
            {['S1', 'S2', 'S3'].map((sec, i) => (
              <span key={sec}>{sec} <span style={{ color: '#c26bff' }}>{isFinite(s.bestSectors[i]) ? s.bestSectors[i].toFixed(1) : '—'}</span></span>
            ))}
          </div>
        </div>

        {/* right: weather + fps + controls */}
        <div className="flex flex-col items-end gap-2 w-60">
          <div className="hud-panel px-3 py-2 flex items-center gap-3 w-full justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xl">{weatherMeta?.icon ?? '☀️'}</span>
              <div>
                <div className="text-[12px] font-bold leading-none">{weatherMeta?.name ?? s.weather.type}</div>
                <div className="text-[10px] text-gray-400">{Math.round(s.weather.temperature)}°C · Wet {Math.round(s.weather.wetness * 100)}%</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-sm font-bold">{s.fps}<span className="text-[9px] text-gray-400"> FPS</span></div>
              <div className="text-[10px] text-gray-400 font-semibold">{s.timeScale}x SPEED</div>
            </div>
          </div>
          <div className="hud-panel px-2 py-1.5 flex gap-1 items-center pointer-events-auto">
            {[1, 2, 4, 8, 16].map(v => (
              <button key={v} onClick={() => p.onTimeScale(v)}
                className={`cam-btn text-[11px] font-bold px-2 py-0.5 rounded border border-white/15 ${s.timeScale === v ? 'active' : 'text-gray-300'}`}>
                {v}x
              </button>
            ))}
            <span className="w-px h-4 bg-white/15 mx-1" />
            {(['high', 'medium', 'low'] as const).map(q => (
              <button key={q} onClick={() => p.onQuality(q)}
                className="cam-btn text-[11px] font-bold px-2 py-0.5 rounded border border-white/15 text-gray-300 uppercase">
                {q[0]}
              </button>
            ))}
            <span className="w-px h-4 bg-white/15 mx-1" />
            <button onClick={p.onExit} className="cam-btn text-[11px] font-bold px-2 py-0.5 rounded border border-white/15 text-gray-300 hover:text-white">
              ✕ EXIT
            </button>
          </div>
        </div>
      </div>

      {/* ============ LEADERBOARD (left) ============ */}
      <div className="absolute left-4 top-[104px] bottom-44 w-[248px] flex flex-col hud-panel pointer-events-auto overflow-hidden">
        <div className="px-3 py-2 hud-title border-b border-white/10 flex justify-between">
          <span>Leaderboard</span><span>{s.standings.length} CARS</span>
        </div>
        <div className="flex-1 overflow-y-auto scroll-slim">
          {s.standings.map((r) => (
            <button
              key={r.id}
              onClick={() => p.onFocus(r.id)}
              className="w-full flex items-center gap-1.5 px-2 py-[5px] text-left hover:bg-white/5 border-b border-white/5"
              style={{ opacity: r.status === 'dnf' ? 0.45 : 1 }}
            >
              <span className="font-display font-bold text-[13px] w-6 text-center"
                style={{ color: r.pos <= 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'][r.pos - 1] : '#cbd2d9' }}>
                {r.pos}
              </span>
              <span className="w-1 self-stretch rounded" style={{ background: r.color }} />
              <span className="font-bold text-[13px] w-10">{r.short}</span>
              <TyreIcon compound={r.tyre} size={16} />
              <span className="flex-1" />
              {r.drs && <span className="text-[9px] font-black px-1 rounded" style={{ background: '#39b54a', color: '#000' }}>DRS</span>}
              {r.inPit && <span className="text-[9px] font-black px-1 rounded" style={{ background: '#ffd12e', color: '#000' }}>PIT</span>}
              {r.posChange > 0 && <span className="text-[10px] text-green-400 font-bold">▲{r.posChange}</span>}
              {r.posChange < 0 && <span className="text-[10px] text-red-400 font-bold">▼{-r.posChange}</span>}
              <span className="text-[11px] text-gray-300 font-semibold w-14 text-right">{r.gap}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ============ TELEMETRY (bottom-left) ============ */}
      {s.focus && (
        <div className="absolute left-4 bottom-4 hud-panel px-4 py-3 w-[248px]">
          <div className="flex justify-between items-baseline">
            <span className="hud-title">Telemetry — {s.focus.name.split(' ').slice(-1)[0]}</span>
            <span className="text-[10px] font-bold text-gray-400">P{s.focus.position} · LAP {s.focus.lap}</span>
          </div>
          <div className="flex items-end gap-3 mt-2">
            <div className="font-display font-black text-4xl leading-none">{s.focus.speed}</div>
            <div className="text-[11px] text-gray-400 font-semibold pb-1">KM/H</div>
            <div className="flex-1" />
            <div className="text-right">
              <div className="font-display font-black text-3xl leading-none" style={{ color: '#e10600' }}>
                {s.focus.gear === 0 ? 'N' : s.focus.gear}
              </div>
              <div className="text-[9px] text-gray-500 font-bold">GEAR</div>
            </div>
          </div>
          {/* RPM */}
          <div className="mt-2 h-2.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
            <div className="rpm-bar h-full rounded-full"
              style={{
                width: `${s.focus.rpm * 100}%`,
                background: s.focus.rpm > 0.92 ? '#e10600' : s.focus.rpm > 0.75 ? '#ffd12e' : '#39b54a',
              }} />
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-3 text-[10px] font-semibold">
            <div>
              <div className="flex justify-between text-gray-400"><span>ERS</span><span>{s.focus.ers}%</span></div>
              <Bar value={s.focus.ers} color="#39b54a" />
            </div>
            <div>
              <div className="flex justify-between text-gray-400"><span>FUEL</span><span>{s.focus.fuel}%</span></div>
              <Bar value={s.focus.fuel} color="#4d9fff" />
            </div>
            <div>
              <div className="flex justify-between text-gray-400">
                <span>TYRE <span style={{ color: s.focus.tyreColor }}>{s.focus.tyre}</span></span><span>{s.focus.tyreWear}%</span>
              </div>
              <Bar value={s.focus.tyreWear} color={s.focus.tyreWear > 80 ? '#e10600' : s.focus.tyreColor} />
            </div>
            <div>
              <div className="flex justify-between text-gray-400"><span>DAMAGE</span><span>{s.focus.damage}%</span></div>
              <Bar value={s.focus.damage} color={s.focus.damage > 50 ? '#e10600' : '#888'} />
            </div>
          </div>
          <div className="flex justify-between mt-2 text-[11px] font-semibold text-gray-300">
            <span>LAST <b className="text-white">{fmtTime(s.focus.lastLap)}</b></span>
            <span>BEST <b style={{ color: '#c26bff' }}>{fmtTime(s.focus.bestLap)}</b></span>
            <span className={s.focus.drs ? 'font-black' : ''} style={{ color: s.focus.drs ? '#39b54a' : '#555' }}>DRS</span>
          </div>
        </div>
      )}

      {/* ============ TRACK MAP + RADAR (bottom-right) ============ */}
      <div className="absolute right-4 bottom-4 flex items-end gap-2">
        <div className="hud-panel p-2">
          <div className="hud-title px-1 pb-1">Radar</div>
          <MiniRadar dots={s.radarDots} size={104} />
        </div>
        <div className="hud-panel p-2">
          <div className="hud-title px-1 pb-1">Track Map</div>
          <TrackMap outline={p.outline} dots={s.mapDots} />
        </div>
      </div>

      {/* ============ CAMERA BAR (bottom-center) ============ */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 hud-panel px-2 py-2 pointer-events-auto max-w-[46rem]">
        <div className="hud-title px-1 pb-1.5 text-center">Camera</div>
        <div className="flex flex-wrap gap-1 justify-center">
          {CAMERA_MODES.map(c => (
            <button key={c.id} onClick={() => p.onCamMode(c.id)}
              className={`cam-btn text-[10px] font-bold px-2 py-1 rounded border border-white/15 ${p.camMode === c.id ? 'active' : 'text-gray-300'}`}>
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
