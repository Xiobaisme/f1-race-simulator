// ============================================================
// 3D F1 Car model (procedural, shared geometry, per-car paint)
// ============================================================
import * as THREE from 'three';

export interface CarVisual {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheels: THREE.Mesh[];
  suspension: THREE.Mesh[];   // arms that bounce
  drsFlap: THREE.Mesh;
  rainLight: THREE.Mesh;
  exhaustL: THREE.Mesh;
  exhaustR: THREE.Mesh;
  paintMat: THREE.MeshPhysicalMaterial;
  tyreMats: THREE.MeshStandardMaterial[];
  blob: THREE.Mesh;
}

// shared geometries (built once)
let GEO: Record<string, THREE.BufferGeometry> | null = null;

function buildGeometries(): Record<string, THREE.BufferGeometry> {
  const g: Record<string, THREE.BufferGeometry> = {};

  // monocoque: sleek body
  g.body = new THREE.BoxGeometry(0.9, 0.42, 3.2);
  g.body.translate(0, 0.5, -0.1);
  // cockpit taper
  g.engine = new THREE.BoxGeometry(0.62, 0.4, 1.6);
  g.engine.translate(0, 0.62, 1.05);
  // shark fin
  g.fin = new THREE.BoxGeometry(0.06, 0.5, 1.7);
  g.fin.translate(0, 0.85, 1.1);
  // nose cone (tapers down to front wing)
  g.nose = new THREE.CylinderGeometry(0.05, 0.13, 1.5, 6);
  g.nose.rotateX(Math.PI / 2 - 0.18);
  g.nose.translate(0, 0.42, -2.15);
  // front wing
  g.fwMain = new THREE.BoxGeometry(1.9, 0.04, 0.5);
  g.fwMain.translate(0, 0.12, -2.75);
  g.fwFlap = new THREE.BoxGeometry(1.9, 0.03, 0.22);
  g.fwFlap.translate(0, 0.22, -2.62);
  g.fwEnd = new THREE.BoxGeometry(0.03, 0.28, 0.55);
  // sidepod inlets
  g.sidepod = new THREE.BoxGeometry(0.34, 0.3, 1.3);
  g.sidepod.translate(0.62, 0.48, -0.1);
  // floor
  g.floor = new THREE.BoxGeometry(1.75, 0.05, 4.4);
  g.floor.translate(0, 0.1, -0.3);
  // rear wing
  g.rwMain = new THREE.BoxGeometry(0.95, 0.05, 0.42);
  g.rwMain.translate(0, 0.95, 2.05);
  g.rwFlap = new THREE.BoxGeometry(0.85, 0.04, 0.3); // DRS flap, pivot at front edge
  g.rwFlap.translate(0, 0, -0.15);
  g.rwEnd = new THREE.BoxGeometry(0.04, 0.5, 0.75);
  g.rwPylon = new THREE.BoxGeometry(0.06, 0.5, 0.5);
  g.rwPylon.translate(0, 0.62, 1.85);
  // diffuser
  g.diffuser = new THREE.BoxGeometry(1.1, 0.25, 0.5);
  g.diffuser.translate(0, 0.25, 2.1);
  // halo: torus arc + pillar
  g.haloArc = new THREE.TorusGeometry(0.42, 0.045, 6, 12, Math.PI * 1.15);
  g.haloPillar = new THREE.BoxGeometry(0.05, 0.4, 0.08);
  // helmet
  g.helmet = new THREE.SphereGeometry(0.17, 10, 8);
  // wheel: tyre + rim merged via groups (use cylinder)
  g.tyre = new THREE.CylinderGeometry(0.36, 0.36, 0.42, 18);
  g.tyre.rotateZ(Math.PI / 2);
  g.rim = new THREE.CylinderGeometry(0.2, 0.2, 0.43, 12);
  g.rim.rotateZ(Math.PI / 2);
  // suspension arm
  g.arm = new THREE.BoxGeometry(0.05, 0.04, 0.75);
  // mirrors
  g.mirror = new THREE.BoxGeometry(0.12, 0.06, 0.06);
  // exhaust
  g.exhaust = new THREE.CylinderGeometry(0.055, 0.065, 0.22, 8);
  g.exhaust.rotateX(Math.PI / 2);
  // rain light
  g.rainLight = new THREE.BoxGeometry(0.1, 0.16, 0.03);
  // contact blob shadow
  g.blob = new THREE.PlaneGeometry(2.4, 5.4);
  g.blob.rotateX(-Math.PI / 2);
  return g;
}

export interface CarMaterials {
  carbon: THREE.MeshStandardMaterial;
  tyre: THREE.MeshStandardMaterial;
  rim: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  visor: THREE.MeshStandardMaterial;
}

let SHARED_MATS: CarMaterials | null = null;

export function sharedMaterials(): CarMaterials {
  if (!SHARED_MATS) {
    SHARED_MATS = {
      carbon: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.55, metalness: 0.5 }),
      tyre: new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.95, metalness: 0 }),
      rim: new THREE.MeshStandardMaterial({ color: 0x9a9ea6, roughness: 0.3, metalness: 0.9 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x777c85, roughness: 0.35, metalness: 0.85 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.1, metalness: 0.6 }),
    };
  }
  return SHARED_MATS;
}

export function buildCar(color: string): CarVisual {
  if (!GEO) GEO = buildGeometries();
  const M = sharedMaterials();
  const group = new THREE.Group();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness: 0.22,
    metalness: 0.55,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.4,
  });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow;
    group.add(m);
    return m;
  };

  add(GEO.body, paintMat);
  add(GEO.engine, paintMat);
  add(GEO.fin, paintMat);
  add(GEO.nose, paintMat);
  add(GEO.fwMain, paintMat);
  add(GEO.fwFlap, M.carbon);
  add(GEO.sidepod, M.carbon);
  const sp2 = add(GEO.sidepod, M.carbon);
  sp2.position.x = -1.24; // mirrored (geometry offset +0.62 twice -> flip)
  sp2.scale.x = 1; // geometry already offset, so place second manually
  sp2.position.x = 0;
  sp2.scale.x = -1;
  add(GEO.floor, M.carbon);
  add(GEO.rwMain, paintMat);
  // DRS flap pivots at its front edge
  const drsPivot = new THREE.Group();
  drsPivot.position.set(0, 1.08, 2.28);
  const drsFlap = new THREE.Mesh(GEO.rwFlap, paintMat);
  drsFlap.castShadow = true;
  drsPivot.add(drsFlap);
  group.add(drsPivot);
  const rwEndL = add(GEO.rwEnd, paintMat);
  rwEndL.position.set(0.48, 0.92, 2.1);
  const rwEndR = add(GEO.rwEnd, paintMat);
  rwEndR.position.set(-0.48, 0.92, 2.1);
  add(GEO.rwPylon, M.carbon);
  add(GEO.diffuser, M.carbon);

  // front wing endplates
  const feL = add(GEO.fwEnd, M.carbon);
  feL.position.set(0.94, 0.24, -2.68);
  const feR = add(GEO.fwEnd, M.carbon);
  feR.position.set(-0.94, 0.24, -2.68);

  // halo
  const halo = add(GEO.haloArc, M.carbon);
  halo.rotation.set(0, -Math.PI / 2 + (Math.PI * 1.15) / 2 - Math.PI / 2, 0);
  halo.rotation.set(Math.PI / 2 * 0 + 0, Math.PI / 2, 0);
  halo.rotation.x = -Math.PI / 2 + 0.35;
  halo.position.set(0, 0.82, 0.28);
  halo.rotation.z = Math.PI / 2 + (Math.PI - Math.PI * 1.15) / 2 + Math.PI * 1.15 / 2;
  // simpler orientation: arc over cockpit
  halo.rotation.set(0, Math.PI / 2, 0);
  halo.rotation.x = -1.25;
  const pillar = add(GEO.haloPillar, M.carbon);
  pillar.position.set(0, 0.72, -0.18);

  // helmet + visor
  const helmet = add(GEO.helmet, new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.3 }));
  helmet.position.set(0, 0.78, 0.35);

  // mirrors
  const mL = add(GEO.mirror, M.carbon);
  mL.position.set(0.5, 0.78, -0.25);
  const mR = add(GEO.mirror, M.carbon);
  mR.position.set(-0.5, 0.78, -0.25);

  // exhausts
  const exhaustL = add(GEO.exhaust, M.metal);
  exhaustL.position.set(0.1, 0.72, 1.92);
  const exhaustR = add(GEO.exhaust, M.metal);
  exhaustR.position.set(-0.1, 0.72, 1.92);

  // rain light (rear)
  const rainLight = add(GEO.rainLight, new THREE.MeshStandardMaterial({
    color: 0x330000, emissive: 0xff0000, emissiveIntensity: 0,
  }), false);
  rainLight.position.set(0, 0.6, 2.32);

  // wheels
  const wheels: THREE.Mesh[] = [];
  const frontWheels: THREE.Mesh[] = [];
  const tyreMats: THREE.MeshStandardMaterial[] = [];
  const wheelPos: [number, number, number][] = [
    [0.82, 0.36, -1.55], [-0.82, 0.36, -1.55],
    [0.82, 0.36, 1.45], [-0.82, 0.36, 1.45],
  ];
  for (let i = 0; i < 4; i++) {
    const wg = new THREE.Group();
    wg.position.set(...wheelPos[i]);
    const tyreMat = M.tyre.clone();
    const tyre = new THREE.Mesh(GEO.tyre, tyreMat);
    tyre.castShadow = true;
    const rim = new THREE.Mesh(GEO.rim, M.rim);
    wg.add(tyre, rim);
    // coloured tyre ring (compound stripe)
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.015, 4, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 }),
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.x = i % 2 === 0 ? 0.22 : -0.22;
    wg.add(ring);
    wg.userData.ring = ring;
    group.add(wg);
    wheels.push(tyre as unknown as THREE.Mesh);
    wheels[wheels.length - 1].userData.spinGroup = wg;
    if (i < 2) frontWheels.push(tyre as unknown as THREE.Mesh);
    tyreMats.push(tyreMat);
  }

  // suspension arms (connect wheels to body; animate Y)
  const suspension: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Mesh(GEO.arm, M.metal);
    arm.castShadow = false;
    const [wx, wy, wz] = wheelPos[i];
    arm.position.set(wx * 0.55, wy + 0.1, wz);
    arm.rotation.y = wx > 0 ? Math.PI / 2 - 0.15 : Math.PI / 2 + 0.15;
    group.add(arm);
    suspension.push(arm);
  }

  // fake contact blob (cheap AO)
  const blob = new THREE.Mesh(GEO.blob, new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
  }));
  blob.position.y = 0.02;
  group.add(blob);

  group.userData.wheelGroups = wheelPos;
  return {
    group, wheels, frontWheels, suspension,
    drsFlap: drsPivot as unknown as THREE.Mesh,
    rainLight, exhaustL, exhaustR, paintMat, tyreMats, blob,
  };
}

const WHEEL_R = 0.36;

export function animateCar(
  v: CarVisual, dt: number, speed: number, steer: number,
  drsOpen: boolean, wetBlink: boolean, time: number,
): void {
  // wheel spin
  const spin = (speed / WHEEL_R) * dt;
  for (const w of v.wheels) w.rotation.x += spin;
  // steer front wheels (rotate group)
  for (const fw of v.frontWheels) {
    const wg = fw.parent as THREE.Group;
    wg.rotation.y = steer * 0.45;
  }
  // suspension bounce (subtle procedural)
  for (let i = 0; i < v.suspension.length; i++) {
    const s = v.suspension[i];
    s.position.y = 0.46 + Math.sin(time * 17 + i * 2.4) * 0.008 * Math.min(1, speed / 30);
  }
  for (const w of v.wheels) {
    const wg = w.parent as THREE.Group;
    const base = 0.36;
    wg.position.y = base + Math.sin(time * 15 + wg.position.z * 3) * 0.006 * Math.min(1, speed / 40);
  }
  // DRS flap
  const target = drsOpen ? -0.55 : 0;
  v.drsFlap.rotation.x += (target - v.drsFlap.rotation.x) * Math.min(1, dt * 8);
  // rain light blinking
  const rl = v.rainLight.material as THREE.MeshStandardMaterial;
  rl.emissiveIntensity = wetBlink ? (Math.sin(time * 12) > 0 ? 4 : 0.4) : 0;
  // exhaust heat shimmer (scale pulse + emissive at high speed)
  const heat = Math.min(1, speed / 85);
  v.exhaustL.scale.setScalar(1 + Math.sin(time * 60) * 0.06 * heat);
  v.exhaustR.scale.setScalar(1 + Math.cos(time * 55) * 0.06 * heat);
}

export function setTyreCompoundColor(v: CarVisual, color: string): void {
  for (const w of v.wheels) {
    const wg = w.parent as THREE.Group;
    const ring = wg.userData.ring as THREE.Mesh | undefined;
    if (ring) (ring.material as THREE.MeshStandardMaterial).color.set(color);
    if (ring) (ring.material as THREE.MeshStandardMaterial).emissive.set(color);
  }
}
