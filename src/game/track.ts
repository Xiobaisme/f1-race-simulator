// ============================================================
// Track builder: spline -> TrackData + Three.js geometry
// ============================================================
import * as THREE from 'three';
import type { TrackData, TrackDef } from './types';

const TWO_PI = Math.PI * 2;

// Catmull-Rom closed interpolation on 2D points
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrackData(def: TrackDef): TrackData {
  const ctrl = def.points;
  const n = ctrl.length;
  const SAMPLES = 1600;

  const px = new Float32Array(SAMPLES);
  const pz = new Float32Array(SAMPLES);
  // sample with centripetal-ish parameter (uniform then resample by arc length)
  const rawX: number[] = [], rawZ: number[] = [];
  const SUB = 40;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < SUB; j++) {
      const t = j / SUB;
      rawX.push(catmullRom(p0[0], p1[0], p2[0], p3[0], t));
      rawZ.push(catmullRom(p0[1], p1[1], p2[1], p3[1], t));
    }
  }
  // resample by arc length
  const segLen: number[] = [];
  let total = 0;
  for (let i = 0; i < rawX.length; i++) {
    const j = (i + 1) % rawX.length;
    const d = Math.hypot(rawX[j] - rawX[i], rawZ[j] - rawZ[i]);
    segLen.push(d); total += d;
  }
  const sampleDist = total / SAMPLES;
  const dist = new Float32Array(SAMPLES);
  {
    let acc = 0, rawI = 0, rawAcc = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const target = s * sampleDist;
      while (rawAcc + segLen[rawI] < target) { rawAcc += segLen[rawI]; rawI = (rawI + 1) % rawX.length; }
      const t = (target - rawAcc) / segLen[rawI];
      const j = (rawI + 1) % rawX.length;
      px[s] = rawX[rawI] + (rawX[j] - rawX[rawI]) * t;
      pz[s] = rawZ[rawI] + (rawZ[j] - rawZ[rawI]) * t;
      dist[s] = target;
      acc = target;
    }
    void acc;
  }

  // tangents, normals, curvature
  const tx = new Float32Array(SAMPLES), tz = new Float32Array(SAMPLES);
  const nx = new Float32Array(SAMPLES), nz = new Float32Array(SAMPLES);
  const curvature = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const a = (i - 1 + SAMPLES) % SAMPLES, b = (i + 1) % SAMPLES;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    tx[i] = dx; tz[i] = dz;
    nx[i] = -dz; nz[i] = dx; // left normal
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = (i - 2 + SAMPLES) % SAMPLES, b = (i + 2) % SAMPLES;
    const angA = Math.atan2(tz[a], tx[a]);
    const angB = Math.atan2(tz[b], tx[b]);
    let dAng = angB - angA;
    while (dAng > Math.PI) dAng -= TWO_PI;
    while (dAng < -Math.PI) dAng += TWO_PI;
    curvature[i] = dAng / (4 * sampleDist);
  }
  // smooth curvature
  for (let pass = 0; pass < 3; pass++) {
    const src = Float32Array.from(curvature);
    for (let i = 0; i < SAMPLES; i++) {
      let s = 0;
      for (let k = -3; k <= 3; k++) s += src[(i + k + SAMPLES) % SAMPLES];
      curvature[i] = s / 7;
    }
  }

  // base speed limit from curvature (reference car: latAccel ~ 5.2g, top 92 m/s)
  const LAT = 51; // m/s^2
  const speedLimit = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const k = Math.abs(curvature[i]);
    let v = k > 0.00012 ? Math.sqrt(LAT / k) : 95;
    // street circuits slower top speed
    const cap = def.character === 'street' ? 80 : def.character === 'highspeed' ? 94 : 90;
    speedLimit[i] = Math.min(cap, Math.max(14, v));
  }
  // braking backward pass
  for (let pass = 0; pass < 2; pass++) {
    for (let i = SAMPLES - 1; i >= 0; i--) {
      const next = (i + 1) % SAMPLES;
      const maxV = Math.sqrt(speedLimit[next] * speedLimit[next] + 2 * 42 * sampleDist);
      if (speedLimit[i] > maxV) speedLimit[i] = maxV;
    }
    for (let i = 0; i < SAMPLES; i++) {
      const next = (i + 1) % SAMPLES;
      const maxV = Math.sqrt(speedLimit[next] * speedLimit[next] + 2 * 42 * sampleDist);
      if (speedLimit[i] > maxV) speedLimit[i] = maxV;
    }
  }

  // sectors at thirds
  const sectors: [number, number] = [total / 3, (2 * total) / 3];

  // DRS zones: find two longest straights (low curvature)
  const straightScore: number[] = [];
  for (let i = 0; i < SAMPLES; i++) straightScore.push(Math.abs(curvature[i]) < 0.0012 ? 1 : 0);
  const runs: [number, number][] = [];
  let runStart = -1;
  for (let i = 0; i <= SAMPLES; i++) {
    const on = i < SAMPLES ? straightScore[i] : 0;
    if (on && runStart < 0) runStart = i;
    if (!on && runStart >= 0) { runs.push([runStart, i]); runStart = -1; }
  }
  runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  const drsZones: [number, number][] = [];
  const drsDetection: number[] = [];
  for (const [a, b] of runs.slice(0, 2)) {
    if ((b - a) * sampleDist < 250) continue;
    const s = a * sampleDist, e = b * sampleDist;
    drsZones.push([s, e]);
    drsDetection.push(Math.max(0, s - 350));
  }

  // pit lane on the main straight near start/finish
  const pitEntry = total - 550;
  const pitExit = 420;
  const pitStopPoint = total - 150;

  return {
    def, length: total, samples: SAMPLES,
    px, pz, nx, nz, tx, tz, curvature, speedLimit, dist,
    sectors, drsZones, drsDetection, pitEntry, pitExit, pitStopPoint,
    sampleDist,
  };
}

// interpolate position at distance d (with lateral offset -1..1 and height y)
export function trackPoint(track: TrackData, d: number, lateral: number, out: THREE.Vector3): THREE.Vector3 {
  const L = track.length;
  let dd = d % L; if (dd < 0) dd += L;
  const f = dd / track.sampleDist;
  const i0 = Math.floor(f) % track.samples;
  const i1 = (i0 + 1) % track.samples;
  const t = f - Math.floor(f);
  const halfW = track.def.width / 2;
  const off = lateral * halfW * 0.86;
  out.set(
    px_(track, i0, i1, t) + nx_(track, i0, i1, t) * off,
    0,
    pz_(track, i0, i1, t) + nz_(track, i0, i1, t) * off,
  );
  return out;
}
function px_(t: TrackData, a: number, b: number, k: number) { return t.px[a] + (t.px[b] - t.px[a]) * k; }
function pz_(t: TrackData, a: number, b: number, k: number) { return t.pz[a] + (t.pz[b] - t.pz[a]) * k; }
function nx_(t: TrackData, a: number, b: number, k: number) { return t.nx[a] + (t.nx[b] - t.nx[a]) * k; }
function nz_(t: TrackData, a: number, b: number, k: number) { return t.nz[a] + (t.nz[b] - t.nz[a]) * k; }

export function trackTangent(track: TrackData, d: number, out: THREE.Vector3): THREE.Vector3 {
  const L = track.length;
  let dd = d % L; if (dd < 0) dd += L;
  const f = dd / track.sampleDist;
  const i0 = Math.floor(f) % track.samples;
  const i1 = (i0 + 1) % track.samples;
  const t = f - Math.floor(f);
  out.set(
    track.tx[i0] + (track.tx[i1] - track.tx[i0]) * t, 0,
    track.tz[i0] + (track.tz[i1] - track.tz[i0]) * t,
  ).normalize();
  return out;
}

export function trackCurvatureAt(track: TrackData, d: number): number {
  let dd = d % track.length; if (dd < 0) dd += track.length;
  return track.curvature[Math.floor(dd / track.sampleDist) % track.samples];
}

// ------------------ THREE geometry ------------------

function ribbon(
  track: TrackData, inner: number, outer: number, y: number,
  color1: THREE.Color, color2: THREE.Color | null, stripeEvery = 0,
): THREE.BufferGeometry {
  const N = 1600;
  const pos = new Float32Array(N * 2 * 3);
  const col = new Float32Array(N * 2 * 3);
  const uv = new Float32Array(N * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const d = (i / N) * track.length;
    const c = new THREE.Vector3();
    trackPoint(track, d, 0, c);
    const t2 = trackTangent(track, d, new THREE.Vector3());
    const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
    const hw = track.def.width / 2;
    const ax = c.x + nrm.x * (hw * inner), az = c.z + nrm.z * (hw * inner);
    const bx = c.x + nrm.x * (hw * outer), bz = c.z + nrm.z * (hw * outer);
    pos.set([ax, y, az], i * 6);
    pos.set([bx, y, bz], i * 6 + 3);
    const stripe = stripeEvery > 0 ? (Math.floor(d / stripeEvery) % 2 === 0) : false;
    const cc = color2 && stripe ? color2 : color1;
    col.set([cc.r, cc.g, cc.b], i * 6);
    col.set([cc.r, cc.g, cc.b], i * 6 + 3);
    uv.set([0, d / 10], i * 4);
    uv.set([1, d / 10], i * 4 + 2);
    const a = i * 2, b = (i * 2 + 2) % (N * 2);
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface TrackMeshes {
  group: THREE.Group;
  bounds: THREE.Box3;
  finishDist: number;
}

export function buildTrackMeshes(track: TrackData, night: boolean): TrackMeshes {
  const group = new THREE.Group();
  const def = track.def;

  // asphalt
  const asphaltColor = new THREE.Color(def.character === 'street' ? 0x3a3d42 : 0x42454b);
  const road = new THREE.Mesh(
    ribbon(track, -1, 1, 0, asphaltColor, null),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.02 }),
  );
  road.receiveShadow = true;
  group.add(road);

  // kerbs
  const kerbA = new THREE.Color(0xd21f26), kerbB = new THREE.Color(0xf2f2f2);
  for (const side of [-1, 1]) {
    const kerb = new THREE.Mesh(
      ribbon(track, side, side * 1.16, 0.015, kerbA, kerbB, 6),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    );
    kerb.receiveShadow = true;
    group.add(kerb);
  }

  // runoff / apron
  const runoff = new THREE.Mesh(
    ribbon(track, -1.16, 1.16, -0.005, new THREE.Color(def.character === 'street' ? 0x55575c : 0x8a8f7a), null),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  runoff.receiveShadow = true;
  group.add(runoff);

  // pit lane ribbon (offset further out on pit straight)
  const pitInner = 1.5, pitOuter = 3.4;
  {
    const N = 400;
    const pos = new Float32Array(N * 2 * 3);
    const idx: number[] = [];
    const d0 = track.pitEntry, d1 = track.pitExit + track.length;
    for (let i = 0; i < N; i++) {
      const d = d0 + ((d1 - d0) * i) / (N - 1);
      const c = trackPoint(track, d, 0, new THREE.Vector3());
      const t2 = trackTangent(track, d, new THREE.Vector3());
      const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
      const hw = track.def.width / 2;
      // pit lane side: right side (negative lateral = right?) pick +1 side
      pos.set([c.x + nrm.x * hw * pitInner, 0.001, c.z + nrm.z * hw * pitInner], i * 6);
      pos.set([c.x + nrm.x * hw * pitOuter, 0.001, c.z + nrm.z * hw * pitOuter], i * 6 + 3);
      const a = i * 2;
      if (i < N - 1) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const pit = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4a4d55, roughness: 0.9 }));
    pit.receiveShadow = true;
    group.add(pit);

    // pit wall
    const wallGeo = new THREE.BufferGeometry();
    const wpos = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N; i++) {
      const d = d0 + ((d1 - d0) * i) / (N - 1);
      const c = trackPoint(track, d, 0, new THREE.Vector3());
      const t2 = trackTangent(track, d, new THREE.Vector3());
      const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
      const hw = track.def.width / 2;
      wpos.set([c.x + nrm.x * hw * pitInner, 0, c.z + nrm.z * hw * pitInner], i * 6);
      wpos.set([c.x + nrm.x * hw * pitInner, 1.0, c.z + nrm.z * hw * pitInner], i * 6 + 3);
    }
    wallGeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
    wallGeo.setIndex(idx);
    wallGeo.computeVertexNormals();
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.7 }));
    wall.castShadow = true;
    group.add(wall);
  }

  // start/finish line (checker)
  {
    const c = trackPoint(track, 0, 0, new THREE.Vector3());
    const t2 = trackTangent(track, 0, new THREE.Vector3());
    const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
    const hw = def.width / 2;
    const tileW = (hw * 2) / 8, tileL = 2.4 / 2;
    const positions: number[] = [];
    const colors: number[] = [];
    const idxArr: number[] = [];
    let vi = 0;
    for (let r = 0; r < 2; r++) {
      for (let cgi = 0; cgi < 8; cgi++) {
        const latA = -hw + cgi * tileW, latB = latA + tileW;
        const lonA = r * tileL - tileL, lonB = lonA + tileL;
        const p = (lat: number, lon: number) => [
          c.x + nrm.x * lat + t2.x * lon, 0.012, c.z + nrm.z * lat + t2.z * lon,
        ];
        positions.push(...p(latA, lonA), ...p(latB, lonA), ...p(latA, lonB), ...p(latB, lonB));
        const white = (r + cgi) % 2 === 0;
        const cc = white ? [1, 1, 1] : [0.08, 0.08, 0.08];
        for (let k = 0; k < 4; k++) colors.push(...cc);
        idxArr.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
        vi += 4;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(idxArr);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    group.add(mesh);
  }

  // barriers (simple walls both sides)
  for (const side of [-1, 1]) {
    const N = 800;
    const pos = new Float32Array(N * 2 * 3);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const d = (i / N) * track.length;
      const c = trackPoint(track, d, 0, new THREE.Vector3());
      const t2 = trackTangent(track, d, new THREE.Vector3());
      const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
      const hw = (def.width / 2) * (def.character === 'street' ? 1.2 : 1.75);
      const bx = c.x + nrm.x * hw * side, bz = c.z + nrm.z * hw * side;
      pos.set([bx, 0, bz], i * 6);
      pos.set([bx, 1.1, bz], i * 6 + 3);
      const a = i * 2, b = (i * 2 + 2) % (N * 2);
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: def.character === 'street' ? 0x9aa0a8 : 0xd8d8d8, roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const wall = new THREE.Mesh(g, mat);
    wall.castShadow = true;
    group.add(wall);
  }

  // ground plane (grass / tarmac)
  {
    const box = new THREE.Box3().setFromObject(group);
    const size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) + 700;
    const cx = (box.max.x + box.min.x) / 2, cz = (box.max.z + box.min.z) / 2;
    const isDesert = def.id === 'bahrain' || def.id === 'qatar';
    const groundMat = new THREE.MeshStandardMaterial({
      color: def.character === 'street' ? 0x33363b : isDesert ? 0xc2a878 : night ? 0x2a4432 : 0x3f7a3a,
      roughness: 1,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, -0.05, cz);
    ground.receiveShadow = true;
    group.add(ground);

    // scatter trees / floodlight poles
    if (def.character !== 'street') {
      const trunkGeo = new THREE.CylinderGeometry(0.28, 0.38, 2.4, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632 });
      for (let i = 0; i < 35; i++) {
        const d = Math.random() * track.length;
        const side = Math.random() > 0.5 ? 1 : -1;
        const off = (def.width / 2) * (5 + Math.random() * 9);
        const c = trackPoint(track, d, 0, new THREE.Vector3());
        const t2 = trackTangent(track, d, new THREE.Vector3());
        const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
        const h = 5.5 + Math.random() * 4;
        const treeGeo = new THREE.ConeGeometry(1.6 + Math.random() * 0.9, h, 6);
        const treeMat = new THREE.MeshStandardMaterial({
          color: isDesert ? 0x8a7a4a : new THREE.Color(0x2d5a27).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08),
          roughness: 1,
        });
        const tree = new THREE.Mesh(treeGeo, treeMat);
        tree.position.set(c.x + nrm.x * off * side, 2.2 + h / 2, c.z + nrm.z * off * side);
        tree.castShadow = true;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(tree.position.x, 1.2, tree.position.z);
        group.add(trunk);
        group.add(tree);
      }
    }
    if (night) {
      // floodlight poles
      const poleGeo = new THREE.CylinderGeometry(0.25, 0.35, 22, 6);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x666a70 });
      const headGeo = new THREE.BoxGeometry(3.2, 1.4, 0.4);
      const headMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0xfff6d8, emissiveIntensity: 3.5,
      });
      const count = Math.floor(track.length / 220);
      for (let i = 0; i < count; i++) {
        const d = (i / count) * track.length;
        const c = trackPoint(track, d, 0, new THREE.Vector3());
        const t2 = trackTangent(track, d, new THREE.Vector3());
        const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
        const side = i % 2 === 0 ? 1 : -1;
        const off = (def.width / 2) * 2.1 * side;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(c.x + nrm.x * off, 11, c.z + nrm.z * off);
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.set(pole.position.x, 22, pole.position.z);
        head.lookAt(c.x, 0, c.z);
        group.add(pole, head);
      }
    }
    // grandstand on main straight
    {
      const standMat = new THREE.MeshStandardMaterial({ color: 0x6d737c, roughness: 0.9 });
      const seatMat = new THREE.MeshStandardMaterial({ color: 0xa83535, roughness: 0.9 });
      for (let k = 0; k < 4; k++) {
        const d = 80 + k * 110;
        const c = trackPoint(track, d, 0, new THREE.Vector3());
        const t2 = trackTangent(track, d, new THREE.Vector3());
        const nrm = new THREE.Vector3(-t2.z, 0, t2.x);
        const off = -(def.width / 2) * 3.8;
        const base = new THREE.Mesh(new THREE.BoxGeometry(56, 7, 13), standMat);
        base.position.set(c.x + nrm.x * off, 3.5, c.z + nrm.z * off);
        base.lookAt(c.x + nrm.x * off + t2.x, 3.5, c.z + nrm.z * off + t2.z);
        base.castShadow = true;
        const seats = new THREE.Mesh(new THREE.BoxGeometry(56, 3, 9), seatMat);
        seats.position.copy(base.position).y = 7.6;
        seats.quaternion.copy(base.quaternion);
        seats.translateZ(-1.5);
        group.add(base, seats);
      }
    }
  }

  const bounds = new THREE.Box3().setFromObject(group);
  return { group, bounds, finishDist: 0 };
}