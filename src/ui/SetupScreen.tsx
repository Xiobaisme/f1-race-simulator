// Pre-race setup: track, weather, laps, roster management
import { useMemo, useState } from 'react';
import type { Driver, RaceConfig, TrackDef, WeatherType } from '../game/types';
import { TRACKS, WEATHER_OPTIONS, generateRandomTrack, randomDriver, blankDriver } from '../game/data';
import DriverEditor from './DriverEditor';
import { TyreIcon } from './widgets';

interface Props {
  roster: Driver[];
  setRoster: (d: Driver[]) => void;
  onStart: (cfg: RaceConfig) => void;
}

const LAPS_OPTIONS = [3, 5, 8, 10, 12, 14, 20];

export default function SetupScreen({ roster, setRoster, onStart }: Props) {
  const [track, setTrack] = useState<TrackDef>(TRACKS[0]);
  const [randomSeed, setRandomSeed] = useState(0);
  const [weather, setWeather] = useState<WeatherType>('sunny');
  const [laps, setLaps] = useState(8);
  const [timeScale, setTimeScale] = useState(8);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [tab, setTab] = useState<'roster' | 'standings'>('roster');

  const championship = useMemo(
    () => [...roster].sort((a, b) => b.career.points - a.career.points).slice(0, 15),
    [roster],
  );

  const addDriver = () => {
    if (roster.length >= 50) return;
    const used = new Set(roster.map(d => d.number));
    // open the editor with an empty slot — driver only joins the roster once saved
    setEditing(blankDriver(used));
  };
  const removeDriver = (id: string) => {
    if (roster.length <= 2) return;
    setRoster(roster.filter(d => d.id !== id));
  };
  const saveDriver = (d: Driver) => {
    const exists = roster.some(x => x.id === d.id);
    setRoster(exists ? roster.map(x => (x.id === d.id ? d : x)) : [...roster, d]);
    setEditing(null);
  };
  const shuffleRoster = () => {
    const used = new Set<number>();
    const fresh = Array.from({ length: roster.length }, () => randomDriver(used));
    // preserve careers by name
    for (const f of fresh) {
      const old = roster.find(r => r.name === f.name);
      if (old) f.career = old.career;
    }
    setRoster(fresh);
  };

  const actualTrack = track.id === 'random' ? generateRandomTrack() : track;
  void randomSeed;

  return (
    <div className="absolute inset-0 overflow-y-auto scroll-slim text-white"
      style={{ background: 'radial-gradient(1200px 700px at 70% -10%, #2a0d12 0%, #0b0d10 55%)' }}>
      <div className="max-w-[1200px] mx-auto px-6 py-8">
        <div className="mb-6">
          <h1 className="font-display font-black text-3xl tracking-wide">
            F1 <span style={{ color: '#e10600' }}>RACE</span> SIMULATOR
          </h1>
          <p className="text-gray-400 text-sm mt-1">Configure your Grand Prix and hit the track</p>
        </div>

        <div className="grid grid-cols-[1fr_380px] gap-5">
          <div className="space-y-5">
            {/* track select */}
            <section className="hud-panel p-4">
              <div className="hud-title mb-3">Track</div>
              <div className="grid grid-cols-3 gap-2">
                {[...TRACKS, { id: 'random', name: 'Random Track', country: '', city: '', character: 'mixed', width: 0, laps: 0, nightCapable: false, description: 'Procedurally generated', points: [] } as TrackDef].map(t => (
                  <button key={t.id} onClick={() => setTrack(t)}
                    className={`text-left p-2.5 rounded border text-[11px] ${track.id === t.id ? 'border-red-600 bg-red-950/30' : 'border-white/10 hover:bg-white/5'}`}>
                    <div className="font-bold text-[12px]">{t.name}</div>
                    <div className="text-gray-500">{t.character}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* weather */}
            <section className="hud-panel p-4">
              <div className="hud-title mb-3">Weather</div>
              <div className="grid grid-cols-4 gap-2">
                {WEATHER_OPTIONS.map(w => (
                  <button key={w.id} onClick={() => setWeather(w.id)}
                    className={`p-2.5 rounded border text-center text-[11px] ${weather === w.id ? 'border-red-600 bg-red-950/30' : 'border-white/10 hover:bg-white/5'}`}>
                    <div className="text-lg">{w.icon}</div>
                    <div className="font-bold">{w.name}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* laps & speed */}
            <section className="hud-panel p-4">
              <div className="hud-title mb-3">Race Length</div>
              <div className="flex gap-2 flex-wrap mb-4">
                {LAPS_OPTIONS.map(l => (
                  <button key={l} onClick={() => setLaps(l)}
                    className={`px-3 py-1.5 rounded border text-[12px] font-bold ${laps === l ? 'border-red-600 bg-red-950/30' : 'border-white/10 hover:bg-white/5'}`}>
                    {l} Laps
                  </button>
                ))}
              </div>
              <div className="hud-title mb-2">Simulation Speed</div>
              <input type="range" min={1} max={20} value={timeScale}
                onChange={e => setTimeScale(+e.target.value)}
                className="stat-slider w-full" />
              <div className="text-[11px] text-gray-400 mt-1">{timeScale}x real time</div>
            </section>

            <button onClick={() => onStart({ track: actualTrack, drivers: roster, laps, weather, timeScale })}
              className="w-full font-display font-black text-lg py-4 rounded tracking-widest"
              style={{ background: '#e10600' }}>
              🏁 START RACE
            </button>

            {/* tyre legend */}
            <section className="hud-panel p-4">
              <div className="hud-title mb-2">Tyre Compounds</div>
              <div className="flex gap-4 text-[11px] font-semibold text-gray-300">
                {['SOFT', 'MEDIUM', 'HARD', 'INTER', 'WET'].map(c => (
                  <span key={c} className="flex items-center gap-1.5"><TyreIcon compound={c} size={18} /> {c}</span>
                ))}
              </div>
            </section>
          </div>

          {/* right column: roster */}
          <div className="hud-panel p-4 flex flex-col max-h-[640px]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex gap-1">
                <button onClick={() => setTab('roster')}
                  className={`cam-btn text-[11px] font-bold px-3 py-1 rounded border border-white/15 ${tab === 'roster' ? 'active' : 'text-gray-300'}`}>
                  DRIVERS ({roster.length})
                </button>
                <button onClick={() => setTab('standings')}
                  className={`cam-btn text-[11px] font-bold px-3 py-1 rounded border border-white/15 ${tab === 'standings' ? 'active' : 'text-gray-300'}`}>
                  🏆 CHAMPIONSHIP
                </button>
              </div>
            </div>

            {tab === 'roster' ? (
              <>
                <div className="flex gap-2 mb-3">
                  <button onClick={addDriver} disabled={roster.length >= 50}
                    className="flex-1 font-bold text-[12px] py-2 rounded border border-green-700 text-green-400 hover:bg-green-900/30 disabled:opacity-30">
                    + ADD DRIVER
                  </button>
                  <button onClick={() => {
                      const used = new Set(roster.map(d => d.number));
                      const next = [...roster];
                      while (next.length < 50) next.push(randomDriver(used));
                      setRoster(next);
                    }}
                    className="px-3 font-bold text-[12px] py-2 rounded border border-white/20 text-gray-300 hover:bg-white/5"
                    title="Fill grid to 50 drivers">
                    ×50
                  </button>
                  <button onClick={shuffleRoster}
                    className="px-3 font-bold text-[12px] py-2 rounded border border-white/20 text-gray-300 hover:bg-white/5">
                    🎲
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto scroll-slim -mr-1 pr-1">
                  {roster.map(d => {
                    const rating = Math.round(Object.values(d.stats).reduce((a, b) => a + b, 0) / 10);
                    return (
                      <div key={d.id} className="flex items-center gap-2 py-1.5 border-b border-white/5 group">
                        <span className="w-1 h-8 rounded" style={{ background: d.color }} />
                        <span className="text-[10px] font-display font-bold text-gray-400 w-6">#{d.number}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-bold truncate">{d.country} {d.name}</div>
                          <div className="text-[10px] text-gray-500 truncate">{d.team}</div>
                        </div>
                        <span className="font-display font-bold text-[13px]" style={{ color: rating > 85 ? '#39b54a' : rating > 65 ? '#ffd12e' : '#e10600' }}>
                          {rating}
                        </span>
                        <button onClick={() => setEditing(d)} className="text-[11px] px-1.5 py-0.5 rounded border border-white/15 text-gray-300 hover:bg-white/10">✎</button>
                        <button onClick={() => removeDriver(d.id)} disabled={roster.length <= 2}
                          className="text-[11px] px-1.5 py-0.5 rounded border border-white/15 text-red-400 hover:bg-red-900/30 disabled:opacity-30">✕</button>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto scroll-slim">
                {championship.length === 0 || championship.every(d => d.career.races === 0) ? (
                  <div className="text-gray-500 text-sm text-center py-10">No races completed yet.<br />Championship data appears after your first Grand Prix.</div>
                ) : championship.map((d, i) => (
                  <div key={d.id} className="flex items-center gap-2 py-1.5 border-b border-white/5">
                    <span className="font-display font-bold text-[13px] w-6 text-center"
                      style={{ color: i < 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'][i] : '#cbd2d9' }}>{i + 1}</span>
                    <span className="w-1 h-7 rounded" style={{ background: d.color }} />
                    <div className="flex-1">
                      <div className="text-[13px] font-bold">{d.country} {d.name}</div>
                      <div className="text-[10px] text-gray-500">
                        {d.career.wins}W · {d.career.podiums} POD · {d.career.poles} POLE · {d.career.fastestLaps} FL · {d.career.dnfs} DNF
                      </div>
                    </div>
                    <span className="font-display font-black text-[15px]" style={{ color: '#e10600' }}>{d.career.points}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="text-[10px] text-gray-500 mt-2">2–50 drivers · stats saved locally across sessions</div>
          </div>
        </div>
      </div>

      {editing && <DriverEditor driver={editing} onSave={saveDriver} onClose={() => setEditing(null)} />}
    </div>
  );
}