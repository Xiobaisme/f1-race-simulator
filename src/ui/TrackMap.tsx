// Track map (bottom-right) + mini radar
import { useEffect, useRef } from 'react';

export function TrackMap({ outline, dots, width = 230, height = 170 }: {
  outline: { x: number; y: number }[];
  dots: { x: number; y: number; color: string; focus: boolean }[];
  width?: number; height?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const outlineRef = useRef(outline);
  outlineRef.current = outline;
  const dotsRef = useRef(dots);
  dotsRef.current = dots;

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = cv.width, h = cv.height;
      ctx.clearRect(0, 0, w, h);
      const pad = 14;
      const pts = outlineRef.current;
      if (pts.length > 2) {
        let minX = 1, maxX = 0, minY = 1, maxY = 0;
        for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
        const rw = maxX - minX || 1, rh = maxY - minY || 1;
        const scale = Math.min((w - pad * 2) / rw, (h - pad * 2) / rh);
        const ox = pad + ((w - pad * 2) - rw * scale) / 2 - minX * scale;
        const oy = pad + ((h - pad * 2) - rh * scale) / 2 - minY * scale;
        const P = (p: { x: number; y: number }) => [p.x * scale + ox, p.y * scale + oy];
        // glow outline
        ctx.beginPath();
        pts.forEach((p, i) => { const [x, y] = P(p); i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 3.5;
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = 5;
        ctx.stroke();
        ctx.shadowBlur = 0;
        // start/finish tick
        const [fx, fy] = P(pts[0]);
        ctx.fillStyle = '#fff';
        ctx.fillRect(fx - 3, fy - 3, 6, 6);
        // dots
        for (const d of dotsRef.current) {
          const [x, y] = P(d);
          if (d.focus) {
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(x, y, d.focus ? 3.6 : 2.6, 0, Math.PI * 2);
          ctx.fillStyle = d.color;
          ctx.fill();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} width={width} height={height} style={{ width, height }} />;
}

export function MiniRadar({ dots, size = 110 }: {
  dots: { dx: number; dz: number; color: string }[]; size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dotsRef = useRef(dots);
  dotsRef.current = dots;

  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const s = cv.width;
      ctx.clearRect(0, 0, s, s);
      const c = s / 2;
      // rings
      for (const r of [c * 0.45, c * 0.9]) {
        ctx.beginPath();
        ctx.arc(c, c, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // self
      ctx.beginPath();
      ctx.arc(c, c, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      const scale = c / 130;
      for (const d of dotsRef.current) {
        const x = c + d.dx * scale, y = c + d.dz * scale;
        if (x < 4 || x > s - 4 || y < 4 || y > s - 4) continue;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} width={size} height={size} style={{ width: size, height: size }} />;
}
