// Post-race: animated podium, full classification, lap chart, stats
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { RaceResults } from '../game/types';
import { fmtTime } from '../game/simulation';
import { TyreIcon } from './widgets';
import { TYRE_COLORS } from '../game/data';

interface Props {
  results: RaceResults;
  onBack: () => void;
}

export default function ResultsScreen({ results, onBack }: Props) {
  const podiumRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const [showTable, setShowTable] = useState(false);
  const top3 = results.results.slice(0, 3);
  const flDriver = results.fastestLap
    ? results.results.find(r => r.driver.id === results.fastestLap!.driverId)?.driver
    : null;
  const dotd = results.results.find(r => r.driver.id === results.driverOfTheDay)?.driver;
  const pole = results.results.find(r => r.driver.id === results.polePosition)?.driver;

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      tl.fromTo('.podium-block', { scaleY: 0 }, { scaleY: 1, duration: 0.9, stagger: 0.25, ease: 'power3.out', transformOrigin: 'bottom' })
        .fromTo('.podium-driver', { y: -40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.25, ease: 'back.out(1.6)' }, '-=0.4')
        .fromTo('.confetti', { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.02 }, '-=0.3')
        .fromTo('.stat-card', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power2.out' }, '-=0.2')
        .add(() => setShowTable(true));
    }, podiumRef);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (showTable && tableRef.current) {
      gsap.fromTo(tableRef.current.querySelectorAll('.result-row'),
        { x: -30, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.35, stagger: 0.03, ease: 'power2.out' });
    }
  }, [showTable]);

  const podiumOrder = [top3[1], top3[0], top3[2]].filter(Boolean);
  const heights = [120, 170, 90];
  const medals = ['🥈', '🥇', '🥉'];

  return (
    <div className="absolute inset-0 overflow-y-auto scroll-slim text-white"
      style={{ background: 'radial-gradient(1000px 600px at 50% -10%, #221a05 0%, #0b0d10 60%)' }}>
      <div ref={podiumRef} className="max-w-[1100px] mx-auto px-6 py-8">
        <div className="text-center mb-2">
          <h1 className="font-display font-black text-3xl tracking-wider">
            🏁 RACE <span style={{ color: '#e10600' }}>COMPLETE</span>
          </h1>
          <p className="text-gray-400 text-sm font-semibold">{results.trackName} · {results.weatherDesc}</p>
        </div>

        {/* confetti emojis */}
        <div className="flex justify-center gap-3 text-2xl mb-2">
          {['🎉', '🍾', '🏆', '🎊', '🥂'].map((c, i) => <span key={i} className="confetti">{c}</span>)}
        </div>

        {/* podium */}
        <div className="flex items-end justify-center gap-4 mb-8 mt-6">
          {podiumOrder.map((r, i) => (
            <div key={r.driver.id} className="flex flex-col items-center w-44">
              <div className="podium-driver text-center mb-2">
                <div className="text-3xl">{medals[i]}</div>
                <div className="font-display font-bold text-[15px] leading-tight mt-1">{r.driver.country} {r.driver.name}</div>
                <div className="text-[11px] text-gray-400 font-semibold">{r.driver.team}</div>
                <div className="font-display text-[12px] mt-1" style={{ color: '#e10600' }}>+{r.points} PTS</div>
              </div>
              <div className="podium-block w-full rounded-t-lg flex items-start justify-center pt-2"
                style={{
                  height: heights[i],
                  background: `linear-gradient(180deg, ${r.driver.color}cc, ${r.driver.color}44)`,
                  border: '1px solid rgba(255,255,255,0.15)',
                }}>
                <span className="font-display font-black text-3xl">{i === 1 ? 1 : i === 0 ? 2 : 3}</span>
              </div>
            </div>
          ))}
        </div>

        {/* stat cards */}
        <div className="grid grid-cols-5 gap-3 mb-8">
          <div className="stat-card hud-panel p-3 text-center">
            <div className="hud-title mb-1">Fastest Lap</div>
            <div className="font-bold text-[14px]" style={{ color: '#c26bff' }}>
              🟣 {flDriver ? flDriver.shortName : '—'}
            </div>
            <div className="text-[12px] text-gray-300 font-semibold">{results.fastestLap ? fmtTime(results.fastestLap.time) : ''}</div>
          </div>
          <div className="stat-card hud-panel p-3 text-center">
            <div className="hud-title mb-1">Driver of the Day</div>
            <div className="font-bold text-[14px]">⭐ {dotd?.shortName ?? '—'}</div>
            <div className="text-[12px] text-gray-300 font-semibold">{dotd?.name ?? ''}</div>
          </div>
          <div className="stat-card hud-panel p-3 text-center">
            <div className="hud-title mb-1">Pole Position</div>
            <div className="font-bold text-[14px]">🚀 {pole?.shortName ?? '—'}</div>
            <div className="text-[12px] text-gray-300 font-semibold">{pole?.name ?? ''}</div>
          </div>
          <div className="stat-card hud-panel p-3 text-center">
            <div className="hud-title mb-1">Total Overtakes</div>
            <div className="font-display font-black text-2xl" style={{ color: '#39b54a' }}>{results.totalOvertakes}</div>
          </div>
          <div className="stat-card hud-panel p-3 text-center">
            <div className="hud-title mb-1">Winning Time</div>
            <div className="font-display font-bold text-[15px]">{fmtTime(results.totalTime)}</div>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_320px] gap-4">
          {/* classification */}
          {showTable && (
            <div ref={tableRef} className="hud-panel overflow-hidden">
              <div className="px-4 py-2.5 hud-title border-b border-white/10">Full Classification</div>
              <div className="max-h-[420px] overflow-y-auto scroll-slim">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0" style={{ background: '#14171c' }}>
                    <tr className="text-gray-400 text-left">
                      <th className="px-3 py-2 w-10">POS</th>
                      <th className="py-2">DRIVER</th>
                      <th className="py-2 w-12">TYRE</th>
                      <th className="py-2 w-20">GAP</th>
                      <th className="py-2 w-20">BEST LAP</th>
                      <th className="py-2 w-14">STOPS</th>
                      <th className="py-2 w-14">OT</th>
                      <th className="py-2 w-14">GRID</th>
                      <th className="py-2 w-14 text-right pr-3">PTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.results.map(r => (
                      <tr key={r.driver.id} className="result-row border-b border-white/5"
                        style={{ opacity: r.status === 'dnf' ? 0.5 : 1 }}>
                        <td className="px-3 py-1.5 font-display font-bold"
                          style={{ color: r.position <= 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'][r.position - 1] : '#cbd2d9' }}>
                          {r.position}
                        </td>
                        <td className="py-1.5">
                          <span className="inline-block w-1 h-4 rounded mr-2 align-middle" style={{ background: r.driver.color }} />
                          <b>{r.driver.country} {r.driver.name}</b>
                          {r.status === 'dnf' && <span className="text-red-400 text-[10px] ml-2">DNF — {r.dnfReason}</span>}
                          {results.driverOfTheDay === r.driver.id && <span className="ml-2">⭐</span>}
                        </td>
                        <td className="py-1.5"><TyreIcon compound={r.tyre} size={17} /></td>
                        <td className="py-1.5 font-semibold text-gray-300">{r.gap}</td>
                        <td className="py-1.5 font-semibold" style={{ color: results.fastestLap?.driverId === r.driver.id ? '#c26bff' : '#cbd2d9' }}>
                          {fmtTime(r.bestLap)}
                        </td>
                        <td className="py-1.5 text-gray-300" title={r.pitStops.map(p => `L${p.lap} ${p.compound} ${p.duration.toFixed(1)}s`).join(' | ')}>
                          {r.pitStops.length}
                        </td>
                        <td className="py-1.5 text-green-400 font-bold">{r.overtakes}</td>
                        <td className="py-1.5 text-gray-400">P{r.gridPos}</td>
                        <td className="py-1.5 pr-3 text-right font-display font-bold" style={{ color: r.points > 0 ? '#e10600' : '#555' }}>
                          {r.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* lap chart + pit history */}
          <div className="flex flex-col gap-4">
            <div className="hud-panel p-3">
              <div className="hud-title mb-2">Lap Chart (positions)</div>
              <LapChart results={results} />
            </div>
            <div className="hud-panel p-3 max-h-[180px] overflow-y-auto scroll-slim">
              <div className="hud-title mb-2">Pit Stop History</div>
              {results.results.filter(r => r.pitStops.length > 0).slice(0, 20).map(r => (
                <div key={r.driver.id} className="text-[11px] py-1 border-b border-white/5 flex justify-between">
                  <span><b>{r.driver.shortName}</b></span>
                  <span className="text-gray-400">
                    {r.pitStops.map((p, i) => (
                      <span key={i} className="ml-1" title={`Lap ${p.lap} — ${p.duration.toFixed(1)}s`}>
                        <span style={{ color: TYRE_COLORS[p.compound] }}>●</span>L{p.lap}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="text-center mt-8">
          <button onClick={onBack}
            className="font-display font-black text-lg px-12 py-4 rounded-xl tracking-widest transition-transform hover:scale-105"
            style={{ background: 'linear-gradient(135deg,#e10600,#a30400)', boxShadow: '0 8px 40px rgba(225,6,0,0.4)' }}>
            🏆 BACK TO PADDOCK
          </button>
        </div>
      </div>
    </div>
  );
}

function LapChart({ results }: { results: RaceResults }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    const chart = results.lapChart;
    if (chart.length < 2) {
      ctx.fillStyle = '#667';
      ctx.font = '12px sans-serif';
      ctx.fillText('Not enough laps for chart', 10, h / 2);
      return;
    }
    const nCars = Math.max(...chart.map(l => l.length));
    const maxPos = Math.min(nCars, 20);
    const drivers = results.results.slice(0, 12); // top 12 lines
    drivers.forEach((r, di) => {
      const dIdx = results.results.indexOf(r);
      ctx.beginPath();
      ctx.strokeStyle = r.driver.color;
      ctx.lineWidth = di < 3 ? 2 : 1.2;
      ctx.globalAlpha = di < 6 ? 1 : 0.55;
      let started = false;
      for (let lap = 0; lap < chart.length; lap++) {
        const pos = chart[lap].indexOf(dIdx) + 1;
        if (pos <= 0 || pos > maxPos) continue;
        const x = (lap / (chart.length - 1)) * (w - 20) + 10;
        const y = ((pos - 1) / (maxPos - 1)) * (h - 24) + 12;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    // pos grid lines
    ctx.fillStyle = '#556';
    ctx.font = '9px sans-serif';
    for (let p = 1; p <= Math.min(maxPos, 10); p++) {
      const y = ((p - 1) / (maxPos - 1)) * (h - 24) + 12;
      ctx.fillText(`P${p}`, 1, y - 2);
    }
  }, [results]);
  return <canvas ref={ref} width={300} height={220} style={{ width: '100%' }} />;
}
