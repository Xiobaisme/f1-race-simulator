// Race screen: 3D viewport + HUD + floating car labels
import { useEffect, useRef, useState } from 'react';
import { RaceScene } from '../game/raceScene';
import type { HUDSnapshot, LabelInfo } from '../game/raceScene';
import type { RaceConfig, RaceResults } from '../game/types';
import { CAMERA_MODES } from '../game/data';
import type { CameraModeId } from '../game/data';
import HUD from './HUD';

interface Props {
  config: RaceConfig;
  onFinish: (r: RaceResults) => void;
  onExit: () => void;
}

export default function RaceScreen({ config, onFinish, onExit }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelLayerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RaceScene | null>(null);
  const labelDivs = useRef(new Map<string, HTMLDivElement>());
  const [snap, setSnap] = useState<HUDSnapshot | null>(null);
  const [camMode, setCamMode] = useState<CameraModeId>('tv');
  const [outline, setOutline] = useState<{ x: number; y: number }[]>([]);
  const camModeRef = useRef(camMode);
  camModeRef.current = camMode;

  useEffect(() => {
    const scene = new RaceScene(containerRef.current!, config);
    sceneRef.current = scene;
    scene.onSnapshot = setSnap;
    scene.onResults = (r) => {
      // linger on finish for a moment before podium
      setTimeout(() => onFinish(r), 5000);
    };
    scene.onLabels = (labels: LabelInfo[]) => {
      const layer = labelLayerRef.current;
      if (!layer) return;
      const seen = new Set<string>();
      for (const l of labels) {
        seen.add(l.id);
        let div = labelDivs.current.get(l.id);
        if (!div) {
          div = document.createElement('div');
          div.className = 'car-label';
          div.innerHTML = `<div class="l1"></div><div class="l2"></div>`;
          layer.appendChild(div);
          labelDivs.current.set(l.id, div);
        }
        div.style.opacity = l.visible ? '1' : '0';
        if (l.visible) {
          div.style.left = `${l.x}px`;
          div.style.top = `${l.y}px`;
          (div.children[0] as HTMLElement).textContent = l.line1;
          (div.children[0] as HTMLElement).style.color = l.color === '#f0f0ec' ? '#fff' : l.color;
          (div.children[1] as HTMLElement).textContent = l.line2;
          (div.children[1] as HTMLElement).style.borderBottom = `2px solid ${l.tyreColor}`;
        }
      }
      for (const [id, div] of labelDivs.current) {
        if (!seen.has(id)) { div.remove(); labelDivs.current.delete(id); }
      }
    };
    setOutline(scene.getTrackOutline());
    scene.start();

    const onKey = (e: KeyboardEvent) => {
      const mode = CAMERA_MODES.find(c => c.key.toLowerCase() === e.key.toLowerCase());
      if (mode) { scene.setCameraMode(mode.id); setCamMode(mode.id); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      scene.dispose();
      labelDivs.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="absolute inset-0 bg-black">
      <div ref={containerRef} className="absolute inset-0" />
      {/* floating labels */}
      <div ref={labelLayerRef} className="absolute inset-0 overflow-hidden pointer-events-none" />
      {/* halo vignette */}
      {camMode === 'halo' && <div className="halo-overlay absolute inset-0 pointer-events-none" />}
      {camMode === 'cockpit' && (
        <div className="absolute inset-x-0 bottom-0 h-24 pointer-events-none"
          style={{ background: 'linear-gradient(to top, rgba(5,6,8,0.9), transparent)' }} />
      )}
      <HUD
        snap={snap}
        outline={outline}
        camMode={camMode}
        onCamMode={(m) => { sceneRef.current?.setCameraMode(m); setCamMode(m); }}
        onFocus={(id) => sceneRef.current?.setFocus(id)}
        onTimeScale={(s) => sceneRef.current?.setTimeScale(s)}
        onQuality={(q) => sceneRef.current?.setQuality(q)}
        onExit={onExit}
      />
    </div>
  );
}
