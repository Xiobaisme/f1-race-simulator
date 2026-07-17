// Driver editor modal
import { useState } from 'react';
import type { Driver, DriverStats } from '../game/types';
import { TEAMS, COUNTRIES_LIST } from './setupData';

const STAT_LABELS: [keyof DriverStats, string][] = [
  ['skill', 'Skill'], ['aggression', 'Aggression'], ['consistency', 'Consistency'],
  ['overtake', 'Overtake'], ['defending', 'Defending'], ['wetSkill', 'Wet Skill'],
  ['pitStrategy', 'Pit Strategy'], ['tyreManagement', 'Tyre Management'],
  ['reliability', 'Reliability'], ['drsEfficiency', 'DRS Efficiency'],
];

export default function DriverEditor({ driver, onSave, onClose }: {
  driver: Driver;
  onSave: (d: Driver) => void;
  onClose: () => void;
}) {
  const [d, setD] = useState<Driver>(JSON.parse(JSON.stringify(driver)));
  const set = <K extends keyof Driver>(k: K, v: Driver[K]) => setD({ ...d, [k]: v });
  const setStat = (k: keyof DriverStats, v: number) => setD({ ...d, stats: { ...d.stats, [k]: v } });
  const overall = Math.round(Object.values(d.stats).reduce((a, b) => a + b, 0) / 10);
  const nameValid = d.name.trim().length > 0;
  const shortValid = d.shortName.trim().length > 0;
  const canSave = nameValid && shortValid;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="hud-panel w-[520px] max-h-[90vh] overflow-y-auto scroll-slim p-6 text-white" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-display font-bold text-lg">EDIT DRIVER</h2>
          <div className="text-right">
            <div className="font-display font-black text-2xl" style={{ color: '#e10600' }}>{overall}</div>
            <div className="text-[9px] text-gray-400 hud-title">RATING</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <label className="col-span-2 text-xs font-semibold text-gray-300">
            NAME {!nameValid && <span className="text-red-500">*required</span>}
            <input value={d.name} placeholder="e.g. Max Verstappen" onChange={e => set('name', e.target.value)}
              className={`mt-1 w-full bg-white/5 border rounded px-2 py-1.5 text-sm outline-none focus:border-red-600 ${!nameValid ? 'border-red-600/60' : 'border-white/15'}`} />
          </label>
          <label className="text-xs font-semibold text-gray-300">
            SHORT (3 letters) {!shortValid && <span className="text-red-500">*</span>}
            <input value={d.shortName} maxLength={3} placeholder="e.g. VER"
              onChange={e => set('shortName', e.target.value.toUpperCase())}
              className={`mt-1 w-full bg-white/5 border rounded px-2 py-1.5 text-sm outline-none focus:border-red-600 ${!shortValid ? 'border-red-600/60' : 'border-white/15'}`} />
          </label>
          <label className="text-xs font-semibold text-gray-300">
            NUMBER
            <input type="number" min={1} max={99} value={d.number}
              onChange={e => set('number', Math.max(1, Math.min(99, +e.target.value)))}
              className="mt-1 w-full bg-white/5 border border-white/15 rounded px-2 py-1.5 text-sm outline-none focus:border-red-600" />
          </label>
          <label className="text-xs font-semibold text-gray-300">
            TEAM
            <select value={d.team} onChange={e => {
              const t = TEAMS.find(t => t.name === e.target.value);
              setD({ ...d, team: e.target.value, color: t?.color ?? d.color });
            }}
              className="mt-1 w-full bg-[#15181d] border border-white/15 rounded px-2 py-1.5 text-sm outline-none">
              {TEAMS.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-300">
            COUNTRY
            <select value={d.country} onChange={e => set('country', e.target.value)}
              className="mt-1 w-full bg-[#15181d] border border-white/15 rounded px-2 py-1.5 text-sm outline-none">
              {COUNTRIES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="col-span-2 text-xs font-semibold text-gray-300 flex items-center gap-3">
            CAR COLOR
            <input type="color" value={d.color} onChange={e => set('color', e.target.value)}
              className="w-12 h-8 rounded border border-white/20 bg-transparent cursor-pointer" />
            <span className="font-mono text-gray-400">{d.color}</span>
          </label>
        </div>

        <div className="hud-title mb-2">Performance Stats</div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-2.5">
          {STAT_LABELS.map(([k, label]) => (
            <label key={k} className="block">
              <div className="flex justify-between text-[11px] font-semibold text-gray-300">
                <span>{label}</span>
                <span style={{ color: d.stats[k] > 85 ? '#39b54a' : d.stats[k] > 60 ? '#ffd12e' : '#e10600' }}>{d.stats[k]}</span>
              </div>
              <input type="range" min={1} max={100} value={d.stats[k]}
                onChange={e => setStat(k, +e.target.value)}
                className="stat-slider w-full" />
            </label>
          ))}
        </div>

        {!canSave && (
          <div className="mt-4 text-[11px] text-red-400 font-semibold">
            Isi NAME dan SHORT dulu sebelum bisa disimpan.
          </div>
        )}
        <div className="flex gap-2 mt-6">
          <button onClick={() => canSave && onSave(d)} disabled={!canSave}
            className="flex-1 font-display font-bold py-2.5 rounded text-sm tracking-widest disabled:opacity-30 disabled:cursor-not-allowed"
            style={{ background: '#e10600' }}>
            SAVE DRIVER
          </button>
          <button onClick={onClose}
            className="px-6 font-display font-bold py-2.5 rounded text-sm border border-white/20 text-gray-300">
            CANCEL
          </button>
        </div>
      </div>
    </div>
  );
}