// F1 Race Simulator — App root
import { useEffect, useState } from 'react';
import type { Driver, RaceConfig, RaceResults } from './game/types';
import { emptyRoster, loadCareers, saveCareers } from './game/data';
import SetupScreen from './ui/SetupScreen';
import RaceScreen from './ui/RaceScreen';
import ResultsScreen from './ui/ResultsScreen';
import gsap from 'gsap';

type Screen = 'setup' | 'race' | 'results';

export default function App() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [roster, setRoster] = useState<Driver[]>(() => emptyRoster(2));
  const [config, setConfig] = useState<RaceConfig | null>(null);
  const [results, setResults] = useState<RaceResults | null>(null);
  const [loading, setLoading] = useState(false);

  // restore careers for roster edits (new drivers keep empty)
  useEffect(() => {
    const careers = loadCareers();
    setRoster(prev => prev.map(d => careers[d.name] ? { ...d, career: careers[d.name] } : d));
  }, []);

  const startRace = (cfg: RaceConfig) => {
    setConfig(cfg);
    setLoading(true);
    // cinematic loading beat while the 3D scene initialises
    setTimeout(() => {
      setScreen('race');
      setLoading(false);
    }, 1200);
  };

  const finishRace = (r: RaceResults) => {
    // update careers
    setRoster(prev => {
      const updated = prev.map(d => {
        const res = r.results.find(x => x.driver.id === d.id || x.driver.name === d.name);
        if (!res) return d;
        const c = { ...d.career };
        c.races += 1;
        if (res.position === 1) c.wins += 1;
        if (res.position <= 3) c.podiums += 1;
        if (res.status === 'dnf') c.dnfs += 1;
        if (res.gridPos === 1) c.poles += 1;
        if (r.fastestLap && r.fastestLap.driverId === res.driver.id) c.fastestLaps += 1;
        c.points += res.points;
        return { ...d, career: c };
      });
      const careers = loadCareers();
      for (const d of updated) careers[d.name] = d.career;
      saveCareers(careers);
      return updated;
    });
    setResults(r);
    setScreen('results');
  };

  return (
    <div className="h-full w-full relative">
      {screen === 'setup' && (
        <SetupScreen roster={roster} setRoster={setRoster} onStart={startRace} />
      )}
      {screen === 'race' && config && (
        <RaceScreen
          config={config}
          onFinish={finishRace}
          onExit={() => setScreen('setup')}
        />
      )}
      {screen === 'results' && results && (
        <ResultsScreen results={results} onBack={() => { setScreen('setup'); setResults(null); }} />
      )}

      {loading && <LoadingOverlay />}
    </div>
  );
}

function LoadingOverlay() {
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.load-bar', { width: '0%' }, { width: '100%', duration: 1.05, ease: 'power2.inOut' });
      gsap.fromTo('.load-title', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5 });
    });
    return () => ctx.revert();
  }, []);
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0d10] text-white">
      <div className="load-title font-display font-black text-3xl tracking-widest mb-2">
        F1 <span style={{ color: '#e10600' }}>RACE</span> SIMULATOR
      </div>
      <div className="text-gray-400 text-sm font-semibold mb-6">BUILDING TRACK · WARMING TYRES · STARTING ENGINES</div>
      <div className="w-72 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
        <div className="load-bar h-full rounded-full" style={{ background: '#e10600' }} />
      </div>
    </div>
  );
}