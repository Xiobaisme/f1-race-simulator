// ============================================================
// RaceScene — Three.js scene, render loop, weather lighting,
// post-processing, car visuals, HUD snapshots, floating labels
// ============================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import type { RaceConfig, CarSim, RaceResults, RaceMessage, WeatherState, TrackData } from './types';
import { buildTrackData, buildTrackMeshes, trackPoint, trackTangent, trackCurvatureAt } from './track';
import { buildCar, animateCar, setTyreCompoundColor } from './car';
import type { CarVisual } from './car';
import { RaceEngine } from './simulation';
import { CameraDirector } from './cameras';
import type { CarPose } from './cameras';
import { RainEffect, SprayEffect, SparksEffect, SkidMarks } from './effects';
import { TYRE_COLORS } from './data';
import type { CameraModeId } from './data';

export interface StandingRow {
  id: string; pos: number; short: string; name: string; number: number;
  color: string; country: string;
  gap: string; interval: string; tyre: string; tyreColor: string; tyreWear: number;
  drs: boolean; inPit: boolean; status: string; dnfReason: string; posChange: number;
}

export interface HUDSnapshot {
  status: string; flag: string; time: number; leaderLap: number; laps: number;
  lightsCount: number;
  standings: StandingRow[];
  fastestLap: { name: string; time: number } | null;
  bestSectors: [number, number, number];
  weather: WeatherState;
  focus: {
    id: string; name: string; speed: number; gear: number; rpm: number;
    ers: number; fuel: number; tyreWear: number; tyre: string; tyreColor: string;
    drs: boolean; damage: number; position: number; lap: number; lastLap: number; bestLap: number;
  } | null;
  fps: number; timeScale: number;
  messages: RaceMessage[];
  mapDots: { x: number; y: number; color: string; focus: boolean }[];
  radarDots: { dx: number; dz: number; color: string }[];
  finished: boolean;
}

export interface LabelInfo {
  id: string; x: number; y: number; visible: boolean;
  line1: string; line2: string; tyreColor: string; color: string;
}

export type Quality = 'high' | 'medium' | 'low';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class RaceScene {
  container: HTMLElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  smaa: SMAAPass;
  afterimage: AfterimagePass;
  controls: OrbitControls;

  engine: RaceEngine;
  track: TrackData;
  director: CameraDirector;
  cars = new Map<string, { visual: CarVisual; sim: CarSim; lastTyre: string }>();
  poses: CarPose[] = [];

  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;

  rain: RainEffect;
  spray: SprayEffect;
  sparks: SparksEffect;
  skids: SkidMarks;

  focusId: string | null = null;
  timeScale: number;
  quality: Quality = 'high';
  autoQuality = true;
  fpsSamples: number[] = [];
  fps = 60;

  startLights: THREE.Mesh[] = [];
  startGantry: THREE.Group | null = null;

  mapBounds = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };

  onSnapshot: (s: HUDSnapshot) => void = () => {};
  onLabels: (l: LabelInfo[]) => void = () => {};
  onResults: (r: RaceResults) => void = () => {};
  resultsSent = false;

  private raf = 0;
  private lastT = 0;
  private frame = 0;
  private disposed = false;
  private clockTime = 0;

  constructor(container: HTMLElement, config: RaceConfig) {
    this.container = container;
    this.timeScale = config.timeScale;

    // detect low-power devices (mobile / touch / old GPU) and start conservative
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 2;
    if (isMobile) { this.quality = 'low'; this.autoQuality = false; }

    // ---- renderer ----
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // PBR environment (reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 1, 2500);
    this.camera.position.set(0, 200, 300);

    // ---- composer ----
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.35, 0.6, 0.85);
    this.composer.addPass(this.bloom);
    this.afterimage = new AfterimagePass();
    (this.afterimage.uniforms as { damp: { value: number } }).damp.value = 0;
    this.afterimage.enabled = false; // disabled permanently: caused ghosting artifacts + extra GPU pass on weak hardware
    this.composer.addPass(this.afterimage);
    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enabled = false;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;

    // ---- lights ----
    this.sun = new THREE.DirectionalLight(0xffffff, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 900;
    const sc = this.sun.shadow.camera;
    sc.left = -130; sc.right = 130; sc.top = 130; sc.bottom = -130;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbdd7ff, 0x3a5f3a, 0.9);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.12);
    this.scene.add(this.ambient);

    // ---- track ----
    const track = buildTrackData(config.track);
    this.track = track;
    const night = config.weather === 'night';
    const meshes = buildTrackMeshes(track, night);
    this.scene.add(meshes.group);
    this.mapBounds = {
      minX: meshes.bounds.min.x, maxX: meshes.bounds.max.x,
      minZ: meshes.bounds.min.z, maxZ: meshes.bounds.max.z,
    };
    this.buildStartGantry();

    // ---- engine ----
    this.engine = new RaceEngine(config, track, {
      onMessage: () => {},
      onLapComplete: () => {},
      onIncidentFX: (car, kind) => this.handleIncidentFX(car, kind),
    });

    // ---- cars ----
    for (const sim of this.engine.cars) {
      const visual = buildCar(sim.driver.color);
      setTyreCompoundColor(visual, TYRE_COLORS[sim.tyre.compound]);
      this.scene.add(visual.group);
      this.cars.set(sim.driver.id, { visual, sim, lastTyre: sim.tyre.compound });
    }

    // ---- director ----
    this.director = new CameraDirector(track, meshes.bounds);
    this.focusId = [...this.engine.cars].sort((a, b) => a.gridPos - b.gridPos)[0].driver.id;

    // ---- effects ----
    this.rain = new RainEffect(this.scene);
    this.spray = new SprayEffect(this.scene);
    this.sparks = new SparksEffect(this.scene);
    this.skids = new SkidMarks(this.scene);

    this.applyWeather(this.engine.weather);
    if (isMobile) this.applyQuality();
    window.addEventListener('resize', this.handleResize);
  }

  private buildStartGantry(): void {
    const c = trackPoint(this.track, 0, 0, new THREE.Vector3());
    const t = trackTangent(this.track, 0, new THREE.Vector3());
    const g = new THREE.Group();
    const w = this.track.def.width / 2 + 1.5;
    const postGeo = new THREE.CylinderGeometry(0.15, 0.15, 6, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x222428 });
    const p1 = new THREE.Mesh(postGeo, mat); p1.position.set(-w, 3, 0);
    const p2 = new THREE.Mesh(postGeo, mat); p2.position.set(w, 3, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.6, 0.6), mat);
    beam.position.y = 6;
    g.add(p1, p2, beam);
    for (let i = 0; i < 5; i++) {
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x1a0000, emissive: 0xff0000, emissiveIntensity: 0 }),
      );
      light.position.set(-2 + i * 1, 5.3, 0);
      g.add(light);
      this.startLights.push(light);
    }
    g.position.copy(c);
    g.rotation.y = Math.atan2(-t.x, -t.z);
    this.scene.add(g);
    this.startGantry = g;
  }

  // ---------------- weather lighting ----------------
  applyWeather(w: WeatherState): void {
    const light = w.lightLevel;
    // sky/fog colors
    let sky: number, fogC: number, sunC: number, sunI: number, hemiI: number;
    switch (w.type) {
      case 'night':
        sky = 0x05070f; fogC = 0x05070f; sunC = 0x8899ff; sunI = 0.5; hemiI = 0.35;
        break;
      case 'sunset':
        sky = 0x3a2a3f; fogC = 0x8a5a4a; sunC = 0xff8844; sunI = 2.2; hemiI = 0.5;
        break;
      case 'heavy-rain':
        sky = 0x5d656e; fogC = 0x666e77; sunC = 0xcfd6dd; sunI = 2.1; hemiI = 1.0;
        break;
      case 'light-rain':
        sky = 0x7d8894; fogC = 0x87929d; sunC = 0xdde3e9; sunI = 2.4; hemiI = 1.0;
        break;
      case 'cloudy':
        sky = 0x9db1c4; fogC = 0xadbfce; sunC = 0xe8ecf0; sunI = 2.6; hemiI = 1.0;
        break;
      default:
        sky = 0x87b5e0; fogC = 0xa8c8e8; sunC = 0xfff4e0; sunI = 3.2; hemiI = 0.9;
    }
    if (w.type === 'dynamic') {
      const wet = w.wetness;
      sky = new THREE.Color(0x87b5e0).lerp(new THREE.Color(0x4a5158), wet).getHex();
      fogC = sky;
      sunI = 3.2 - wet * 2;
    }
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(fogC, w.type === 'night' ? 0.0016 : 0.0009 + w.wetness * 0.0012);
    this.sun.color.set(sunC);
    this.sun.intensity = sunI * (0.4 + light * 0.6);
    this.hemi.intensity = hemiI;
    this.scene.environmentIntensity = 0.45 + light * 0.4;
    this.renderer.toneMappingExposure = w.type === 'night' ? 1.25 : 1.05;
    this.bloom.strength = w.type === 'night' ? 0.55 : w.type === 'sunset' ? 0.42 : 0.28;

    // sun position
    const el = Math.max(0.15, w.sunElevation);
    const az = w.type === 'sunset' ? 2.6 : 1.1;
    const r = 500;
    this.sun.userData.offset = new THREE.Vector3(
      Math.cos(el) * Math.cos(az) * r,
      Math.sin(el) * r,
      Math.cos(el) * Math.sin(az) * r,
    );
  }

  // ---------------- camera / focus API ----------------
  setCameraMode(mode: CameraModeId): void {
    this.director.mode = mode;
    this.controls.enabled = mode === 'free';
    if (mode === 'free') {
      const focus = this.getFocusPose();
      if (focus) {
        this.controls.target.copy(focus.pos);
        this.camera.position.copy(focus.pos).add(new THREE.Vector3(30, 20, 30));
      }
    }
  }
  setFocus(id: string): void { this.focusId = id; }
  setTimeScale(s: number): void { this.timeScale = s; }
  setQuality(q: Quality): void {
    this.quality = q;
    this.autoQuality = false;
    this.applyQuality();
  }
  private applyQuality(): void {
    const q = this.quality;
    this.renderer.setPixelRatio(q === 'high' ? Math.min(window.devicePixelRatio, 2) : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : 1);
    this.sun.castShadow = q !== 'low';
    this.afterimage.enabled = false;
    this.smaa.enabled = q === 'high';
    this.bloom.enabled = q === 'high';
    this.sun.shadow.mapSize.set(q === 'high' ? 1024 : 512, q === 'high' ? 1024 : 512);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null as unknown as THREE.RenderTarget; }
    this.handleResize();
  }

  private getFocusPose(): CarPose | undefined {
    return this.poses.find(p => p.car.driver.id === this.focusId) ?? this.poses[0];
  }

  private handleIncidentFX(car: CarSim, kind: 'lockup' | 'spin' | 'crash' | 'puncture'): void {
    const entry = this.cars.get(car.driver.id);
    if (!entry) return;
    const pos = entry.visual.group.position;
    if (kind === 'crash') this.sparks.burst(pos, 40, 12);
    if (kind === 'lockup') {
      this.spray.emit(pos, _v1.set(0, 0, 0), 14, 1.2, 0xdddddd);
      this.sparks.burst(pos, 8, 5);
    }
    if (kind === 'spin') this.spray.emit(pos, _v1.set(0, 0, 0), 30, 2, 0xcabb9a);
    if (kind === 'puncture') this.spray.emit(pos, _v1.set(0, 0, 0), 20, 1, 0x888888);
    // skid marks
    const t = trackTangent(this.track, car.dist, _v2);
    this.skids.add(pos, Math.atan2(-t.x, -t.z));
    this.skids.add(_v1.copy(pos).addScaledVector(t, -3), Math.atan2(-t.x, -t.z));
  }

  // ---------------- main loop ----------------
  start(): void {
    this.lastT = performance.now();
    const loop = () => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - this.lastT) / 1000);
      this.lastT = now;
      this.tick(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private tick(dt: number): void {
    this.frame++;
    this.clockTime += dt;

    // fps
    if (dt > 0) this.fpsSamples.push(1 / dt);
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    if (this.frame % 30 === 0 && this.fpsSamples.length) {
      this.fps = Math.round(this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length);
      // auto quality degrade
      if (this.autoQuality && this.frame > 300) {
        if (this.fps < 38 && this.quality === 'high') { this.quality = 'medium'; this.applyQualityAuto(); }
        else if (this.fps < 26 && this.quality === 'medium') { this.quality = 'low'; this.applyQualityAuto(); }
      }
    }

    // sim
    this.engine.update(dt, this.timeScale);

    // dynamic weather transitions
    if (this.frame % 90 === 0) this.applyWeather(this.engine.weather);

    // ---- update car visuals ----
    this.poses.length = 0;
    const wet = this.engine.weather.wetness;
    for (const { visual, sim, lastTyre } of this.cars.values()) {
      trackPoint(this.track, sim.dist, sim.lateral, _v1);
      _v1.y += 0.02 + (sim.spinTimer > 0 ? Math.abs(Math.sin(this.clockTime * 8)) * 0.05 : 0);
      visual.group.position.copy(_v1);
      trackTangent(this.track, sim.dist, _v2);
      let yaw = Math.atan2(-_v2.x, -_v2.z);
      if (sim.spinTimer > 0) yaw += this.clockTime * 9 % (Math.PI * 2);
      visual.group.rotation.set(0, yaw, 0);
      // pitch under braking/accel subtle
      visual.group.rotation.x = Math.max(-0.02, Math.min(0.02, -sim.speed * 0.00004));

      const steer = trackCurvatureAt(this.track, sim.dist + 8) * 12;
      const wetBlink = wet > 0.2 || this.engine.scActive || sim.status === 'pit-lane' || sim.status === 'pit-stop';
      animateCar(visual, dt * this.timeScale, sim.speed, Math.max(-0.6, Math.min(0.6, steer)), sim.drsActive, wetBlink, this.clockTime);

      if (sim.tyre.compound !== lastTyre) {
        setTyreCompoundColor(visual, TYRE_COLORS[sim.tyre.compound]);
        this.cars.get(sim.driver.id)!.lastTyre = sim.tyre.compound;
      }

      this.poses.push({ pos: visual.group.position, dir: _v2.clone(), speed: sim.speed, car: sim });
    }

    // ---- effects ----
    const camPos = this.camera.position;
    this.rain.update(dt, camPos, this.engine.weather.rainIntensity, _v1.set(2, 0, 1));
    this.spray.update(dt);
    this.sparks.update(dt);
    this.skids.update(dt);
    // spray behind cars when wet
    if (wet > 0.22 && this.frame % 2 === 0) {
      for (const p of this.poses) {
        if (p.speed > 25 && p.car.status !== 'dnf') {
          _v1.copy(p.pos).addScaledVector(p.dir, -2.5);
          this.spray.emit(_v1, _v2.copy(p.dir).negate(), 2, 1.2, 0xccdde8);
        }
      }
    }

    // ---- start lights ----
    const lc = this.engine.status === 'lights' ? this.engine.lightsCount : this.engine.status === 'racing' && this.engine.time - this.engine.lightsOut < 1.2 ? 0 : this.engine.status === 'prestart' ? 0 : -1;
    this.startLights.forEach((l, i) => {
      const m = l.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = lc > i ? 4 : 0;
    });
    if (this.startGantry) this.startGantry.visible = this.engine.status !== 'racing' || this.engine.time - this.engine.lightsOut < 3;

    // ---- camera ----
    if (this.director.mode === 'free') {
      this.controls.update();
    } else {
      this.director.update(dt, this.camera, this.poses, this.focusId, this.timeScale);
    }

    // ---- sun follows action ----
    const focus = this.getFocusPose();
    if (focus) {
      const off = this.sun.userData.offset as THREE.Vector3;
      this.sun.position.copy(focus.pos).add(off);
      this.sun.target.position.copy(focus.pos);
    }

    // ---- render ----
    this.composer.render();

    // ---- HUD snapshot 15Hz ----
    if (this.frame % 4 === 0) this.emitSnapshot();

    // ---- labels every frame ----
    this.emitLabels();

    // ---- results ----
    if (this.engine.results && !this.resultsSent) {
      this.resultsSent = true;
      this.onResults(this.engine.results);
    }
  }

  private applyQualityAuto(): void {
    const q = this.quality;
    this.renderer.setPixelRatio(q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : 1);
    this.sun.castShadow = false;
    this.afterimage.enabled = false;
    this.bloom.enabled = false;
    this.smaa.enabled = false;
    this.handleResize();
  }

  // ---------------- HUD data ----------------
  private emitSnapshot(): void {
    const e = this.engine;
    const ordered = [...e.cars].sort((a, b) => a.position - b.position);
    const leader = ordered.find(c => c.status !== 'dnf') ?? ordered[0];

    const standings: StandingRow[] = e.cars
      .map(car => {
        let gap = '—', interval = '—';
        if (car.status === 'dnf') { gap = 'DNF'; interval = 'DNF'; }
        else if (car.status === 'finished' && leader) {
          gap = car === leader ? 'LEADER' : `+${(car.finishTime - leader.finishTime).toFixed(1)}`;
        } else if (leader && car !== leader) {
          const g = (leader.dist - car.dist) / Math.max(25, car.speed);
          gap = `+${g.toFixed(1)}`;
        } else gap = 'LEADER';
        const idx = ordered.indexOf(car);
        if (car.status !== 'dnf' && idx > 0) {
          const ah = ordered[idx - 1];
          interval = `+${((ah.dist - car.dist) / Math.max(25, car.speed)).toFixed(1)}`;
        } else if (idx === 0) interval = '—';
        return {
          id: car.driver.id, pos: car.position, short: car.driver.shortName,
          name: car.driver.name, number: car.driver.number, color: car.driver.color,
          country: car.driver.country,
          gap, interval,
          tyre: car.tyre.compound, tyreColor: TYRE_COLORS[car.tyre.compound], tyreWear: Math.round(car.tyre.wear),
          drs: car.drsActive, inPit: car.status.startsWith('pit'),
          status: car.status, dnfReason: car.dnfReason,
          posChange: car.prevPosition - car.position,
        };
      })
      .sort((a, b) => a.pos - b.pos);

    // map dots
    const b = this.mapBounds;
    const sx = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const mapDots = this.poses
      .filter(p => p.car.status !== 'dnf')
      .map(p => ({
        x: (p.pos.x - b.minX) / sx,
        y: (p.pos.z - b.minZ) / sx,
        color: p.car.driver.color,
        focus: p.car.driver.id === this.focusId,
      }));

    // radar around focus car
    const radarDots: { dx: number; dz: number; color: string }[] = [];
    const focus = this.getFocusPose();
    if (focus) {
      for (const p of this.poses) {
        if (p === focus || p.car.status === 'dnf') continue;
        const dx = p.pos.x - focus.pos.x, dz = p.pos.z - focus.pos.z;
        if (Math.abs(dx) < 120 && Math.abs(dz) < 120) radarDots.push({ dx, dz, color: p.car.driver.color });
      }
    }

    const f = focus?.car;
    const snap: HUDSnapshot = {
      status: e.status, flag: e.flag, time: e.time,
      leaderLap: Math.min(e.leaderLap, e.laps), laps: e.laps,
      lightsCount: e.status === 'lights' ? e.lightsCount : 0,
      standings,
      fastestLap: e.fastestLap ? {
        name: e.cars.find(c => c.driver.id === e.fastestLap!.driverId)?.driver.name ?? '',
        time: e.fastestLap.time,
      } : null,
      bestSectors: e.bestSectors,
      weather: { ...e.weather },
      focus: f ? {
        id: f.driver.id, name: f.driver.name,
        speed: Math.round(f.speed * 3.6),
        gear: gearFor(f.speed), rpm: rpmFor(f.speed),
        ers: Math.round(f.ers), fuel: Math.round(f.fuel),
        tyreWear: Math.round(f.tyre.wear), tyre: f.tyre.compound,
        tyreColor: TYRE_COLORS[f.tyre.compound],
        drs: f.drsActive, damage: Math.round(f.damage),
        position: f.position, lap: Math.min(f.lap, e.laps),
        lastLap: f.lastLapTime, bestLap: f.bestLapTime,
      } : null,
      fps: this.fps, timeScale: this.timeScale,
      messages: e.messages.slice(-8),
      mapDots, radarDots,
      finished: !!e.results,
    };
    this.onSnapshot(snap);
  }

  private emitLabels(): void {
    const labels: LabelInfo[] = [];
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const camPos = this.camera.position;
    // pick cars: top 3 + focus + near camera
    const sorted = [...this.poses].sort((a, b) => a.car.position - b.car.position);
    const chosen = new Set<CarPose>();
    sorted.slice(0, 3).forEach(p => chosen.add(p));
    const focus = this.getFocusPose();
    if (focus) chosen.add(focus);
    for (const p of this.poses) {
      if (chosen.size >= 14) break;
      if (p.car.status === 'dnf') continue;
      if (p.pos.distanceTo(camPos) < 180) chosen.add(p);
    }
    for (const p of chosen) {
      if (p.car.status === 'dnf') continue;
      _v1.copy(p.pos);
      _v1.y += 2.6;
      const screen = _v1.project(this.camera);
      const visible = screen.z < 1 && Math.abs(screen.x) < 1.05 && Math.abs(screen.y) < 1.05;
      labels.push({
        id: p.car.driver.id,
        x: (screen.x * 0.5 + 0.5) * w,
        y: (-screen.y * 0.5 + 0.5) * h,
        visible,
        line1: p.car.driver.name.split(' ').slice(-1)[0].toUpperCase(),
        line2: `P${p.car.position} | #${p.car.driver.number}`,
        tyreColor: TYRE_COLORS[p.car.tyre.compound],
        color: p.car.driver.color,
      });
    }
    this.onLabels(labels);
  }

  getTrackOutline(): { x: number; y: number }[] {
    const pts: { x: number; y: number }[] = [];
    const b = this.mapBounds;
    const sx = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    const N = 400;
    for (let i = 0; i < N; i++) {
      const d = (i / N) * this.track.length;
      trackPoint(this.track, d, 0, _v1);
      pts.push({ x: (_v1.x - b.minX) / sx, y: (_v1.z - b.minZ) / sx });
    }
    return pts;
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
    this.scene.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(m => m.dispose());
      else if (mat) mat.dispose();
    });
  }
}

function gearFor(speed: number): number {
  const kmh = speed * 3.6;
  if (kmh < 1) return 0;
  if (kmh < 60) return 1;
  if (kmh < 90) return 2;
  if (kmh < 125) return 3;
  if (kmh < 160) return 4;
  if (kmh < 195) return 5;
  if (kmh < 235) return 6;
  if (kmh < 280) return 7;
  return 8;
}
function rpmFor(speed: number): number {
  const bands = [0, 60, 90, 125, 160, 195, 235, 280, 340];
  const kmh = speed * 3.6;
  const g = gearFor(speed);
  if (g === 0) return 0.15;
  const lo = bands[g - 1], hi = bands[g];
  return Math.min(1, 0.35 + 0.65 * ((kmh - lo) / (hi - lo)));
}