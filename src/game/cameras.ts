// ============================================================
// Camera Director — 14 broadcast camera modes
// ============================================================
import * as THREE from 'three';
import type { CarSim, TrackData } from './types';
import { trackPoint, trackTangent } from './track';
import type { CameraModeId } from './data';

export interface CarPose {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  car: CarSim;
}

interface BroadcastCam { pos: THREE.Vector3; dist: number; }

export class CameraDirector {
  mode: CameraModeId = 'tv';
  track: TrackData;
  broadcastCams: BroadcastCam[] = [];
  cornerCam: { pos: THREE.Vector3; look: THREE.Vector3 };
  finishCam: { pos: THREE.Vector3; look: THREE.Vector3 };
  pitCam: { pos: THREE.Vector3; look: THREE.Vector3 };

  private currentBC = 0;
  private sideCamPos = new THREE.Vector3();
  private sideCamDist = -1;
  private cineTimer = 0;
  private cineShot = 0;
  private cineStart = new THREE.Vector3();
  private cineEnd = new THREE.Vector3();
  private cineDur = 6;
  private smoothPos = new THREE.Vector3(0, 200, 0);
  private smoothLook = new THREE.Vector3();
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpC = new THREE.Vector3();

  constructor(track: TrackData, bounds: THREE.Box3) {
    this.track = track;
    // broadcast cameras around the lap
    const n = 12;
    for (let i = 0; i < n; i++) {
      const d = (i / n) * track.length + 50;
      const c = trackPoint(track, d, 0, new THREE.Vector3());
      const t = trackTangent(track, d, new THREE.Vector3());
      const nrm = new THREE.Vector3(-t.z, 0, t.x);
      const side = i % 2 === 0 ? 1 : -1;
      const p = c.clone().addScaledVector(nrm, side * (track.def.width * 1.8 + 10));
      p.y = 9 + (i % 3) * 4;
      this.broadcastCams.push({ pos: p, dist: d });
    }
    // corner cam: sharpest corner
    let maxK = 0, maxI = 0;
    for (let i = 0; i < track.samples; i++) {
      if (Math.abs(track.curvature[i]) > maxK) { maxK = Math.abs(track.curvature[i]); maxI = i; }
    }
    const cd = maxI * track.sampleDist;
    const cc = trackPoint(track, cd, 0, new THREE.Vector3());
    const ct = trackTangent(track, cd, new THREE.Vector3());
    const cn = new THREE.Vector3(-ct.z, 0, ct.x);
    const camP = cc.clone().addScaledVector(cn, track.def.width * 1.6 + 8);
    camP.y = 7;
    this.cornerCam = { pos: camP, look: cc.clone() };

    // finish line cam
    const fc = trackPoint(track, 4, 0, new THREE.Vector3());
    const ft = trackTangent(track, 4, new THREE.Vector3());
    const fn = new THREE.Vector3(-ft.z, 0, ft.x);
    const fp = fc.clone().addScaledVector(fn, track.def.width * 0.9 + 3);
    fp.y = 1.6;
    this.finishCam = { pos: fp, look: fc.clone().setY(0.8) };

    // pit lane cam
    const pc = trackPoint(track, track.pitStopPoint, 0, new THREE.Vector3());
    const pt = trackTangent(track, track.pitStopPoint, new THREE.Vector3());
    const pn = new THREE.Vector3(-pt.z, 0, pt.x);
    const pp = pc.clone().addScaledVector(pn, -(track.def.width * 1.5 + 6));
    pp.y = 5;
    this.pitCam = { pos: pp, look: pc.clone() };

    // start high above center
    const center = bounds.getCenter(new THREE.Vector3());
    this.smoothPos.set(center.x, 250, center.z);
    this.smoothLook.copy(center);
  }

  private findPose(poses: CarPose[], carId: string | null): CarPose {
    if (carId) {
      const p = poses.find(p => p.car.driver.id === carId);
      if (p) return p;
    }
    // leader
    const sorted = [...poses].sort((a, b) => b.car.dist - a.car.dist);
    return sorted[0];
  }

  update(
    dt: number, camera: THREE.PerspectiveCamera, poses: CarPose[],
    focusId: string | null, timeScale: number,
  ): { label: string } {
    if (poses.length === 0) return { label: '' };
    const focus = this.findPose(poses, focusId);
    const targetFov = { v: 50 };
    // easing happens in *simulation* time so cameras keep up at high time scales
    const sdt = Math.min(dt, 0.1) * Math.min(Math.max(timeScale, 1), 10);

    switch (this.mode) {
      case 'tv': this.tvCam(sdt, camera, focus); break;
      case 'helicopter': this.heliCam(sdt, camera, poses, targetFov); break;
      case 'drone': this.droneCam(sdt, camera, focus); break;
      case 'side': this.sideCam(sdt, camera, focus); break;
      case 'front': this.frontCam(sdt, camera, focus); break;
      case 'rear': this.rearCam(sdt, camera, focus); break;
      case 'chase': this.chaseCam(sdt, camera, focus); break;
      case 'cockpit': this.cockpitCam(camera, focus, 0.95, 88); break;
      case 'halo': this.cockpitCam(camera, focus, 1.05, 78); break;
      case 'free': break; // orbit controls handle it
      case 'cinematic': this.cineCam(sdt, camera, focus, targetFov); break;
      case 'pitlane': this.staticCam(sdt, camera, this.pitCam.pos, this.pitCam.look, focus, 40); break;
      case 'corner': this.staticCam(sdt, camera, this.cornerCam.pos, this.cornerCam.look, focus, 42); break;
      case 'finish': this.finishLineCam(sdt, camera, poses); break;
    }

    // fov easing
    camera.fov += (targetFov.v - camera.fov) * Math.min(1, sdt * 3);
    camera.updateProjectionMatrix();
    return { label: this.mode };
  }

  private ease(pos: THREE.Vector3, look: THREE.Vector3, k: number, dt: number, camera: THREE.PerspectiveCamera): void {
    const f = Math.min(1, dt * k);
    this.smoothPos.lerp(pos, f);
    this.smoothLook.lerp(look, f);
    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothLook);
  }

  private snap(pos: THREE.Vector3, look: THREE.Vector3, camera: THREE.PerspectiveCamera): void {
    this.smoothPos.copy(pos);
    this.smoothLook.copy(look);
    camera.position.copy(pos);
    camera.lookAt(look);
  }

  // 1. TV Broadcast: fixed cameras, cut to nearest
  private tvCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    const carD = ((focus.car.dist % this.track.length) + this.track.length) % this.track.length;
    let best = this.currentBC, bestD = Infinity;
    for (let i = 0; i < this.broadcastCams.length; i++) {
      let dd = Math.abs(this.broadcastCams[i].dist - carD);
      dd = Math.min(dd, this.track.length - dd);
      if (dd < bestD) { bestD = dd; best = i; }
    }
    if (best !== this.currentBC && bestD < 220) {
      this.currentBC = best;
      this.snap(this.broadcastCams[best].pos, focus.pos, camera);
    }
    const cam = this.broadcastCams[this.currentBC];
    this.tmpA.copy(cam.pos);
    this.tmpB.copy(focus.pos);
    this.ease(this.tmpA, this.tmpB, 30, dt, camera);
  }

  // 2. Helicopter: sees whole pack, auto zoom
  private heliCam(dt: number, camera: THREE.PerspectiveCamera, poses: CarPose[], fov: { v: number }): void {
    // follow the leading pack (cars within 350m of the leader) so cars stay visible
    const running = poses.filter(p => p.car.status !== 'dnf');
    const list = running.length ? running : poses;
    const leader = [...list].sort((a, b) => b.car.dist - a.car.dist)[0];
    const pack = list.filter(p => leader.car.dist - p.car.dist < 220);
    const centroid = this.tmpA.set(0, 0, 0);
    for (const p of pack) centroid.add(p.pos);
    centroid.divideScalar(pack.length);
    let spread = 50;
    for (const p of pack) spread = Math.max(spread, centroid.distanceTo(p.pos));
    const height = Math.min(180, Math.max(50, spread * 0.8 + 38));
    this.tmpB.copy(centroid);
    this.tmpB.y = 0;
    this.tmpC.copy(centroid).add(new THREE.Vector3(height * 0.16, height, height * 0.12));
    this.ease(this.tmpC, this.tmpB, 2.4, dt, camera);
    fov.v = Math.min(50, Math.max(26, 20 + spread / 6));
  }

  // 3. Drone: agile chase above-behind
  private droneCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    this.tmpA.copy(focus.pos).addScaledVector(focus.dir, -26).add(new THREE.Vector3(0, 14, 0));
    this.tmpA.add(this.tmpB.set(-focus.dir.z, 0, focus.dir.x).multiplyScalar(Math.sin(performance.now() * 0.0004) * 10));
    this.tmpC.copy(focus.pos).addScaledVector(focus.dir, 20);
    this.ease(this.tmpA, this.tmpC, 14, dt, camera);
  }

  // 4. Side camera: trackside, car sweeps past
  private sideCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    const carD = ((focus.car.dist % this.track.length) + this.track.length) % this.track.length;
    let dd = Math.abs(this.sideCamDist - carD);
    dd = Math.min(dd, this.track.length - dd);
    if (this.sideCamDist < 0 || dd > 260) {
      // place ahead of the car
      const d = carD + 130;
      this.sideCamDist = d % this.track.length;
      const c = trackPoint(this.track, d, 0, new THREE.Vector3());
      const t = trackTangent(this.track, d, new THREE.Vector3());
      const nrm = new THREE.Vector3(-t.z, 0, t.x);
      const side = Math.random() > 0.5 ? 1 : -1;
      this.sideCamPos.copy(c).addScaledVector(nrm, side * (this.track.def.width * 0.9 + 5));
      this.sideCamPos.y = 1.3;
      this.snap(this.sideCamPos, c, camera);
    }
    this.tmpB.copy(focus.pos).setY(1);
    this.ease(this.sideCamPos, this.tmpB, 14, dt, camera);
  }

  // 5. Front camera: in front looking back
  private frontCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    this.tmpA.copy(focus.pos).addScaledVector(focus.dir, 13).add(this.tmpB.set(0, 1.6, 0));
    this.tmpC.copy(focus.pos).add(this.tmpB.set(0, 1, 0));
    this.ease(this.tmpA, this.tmpC, 60, dt, camera);
  }

  // 6. Rear camera: behind looking forward over the car
  private rearCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    this.tmpA.copy(focus.pos).addScaledVector(focus.dir, -9).add(this.tmpB.set(0, 2.6, 0));
    this.tmpC.copy(focus.pos).addScaledVector(focus.dir, 30);
    this.ease(this.tmpA, this.tmpC, 60, dt, camera);
  }

  // 7. Chase: classic racing view
  private chaseCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose): void {
    this.tmpA.copy(focus.pos).addScaledVector(focus.dir, -11).add(this.tmpB.set(0, 3.4, 0));
    this.tmpC.copy(focus.pos).addScaledVector(focus.dir, 24).setY(1.2);
    this.ease(this.tmpA, this.tmpC, 60, dt, camera);
  }

  // 8/9. Cockpit & Halo
  private cockpitCam(camera: THREE.PerspectiveCamera, focus: CarPose, h: number, fov: number): void {
    const p = this.tmpA.copy(focus.pos)
      .addScaledVector(focus.dir, 0.55)
      .add(this.tmpB.set(0, h + 0.25, 0));
    const l = this.tmpC.copy(focus.pos).addScaledVector(focus.dir, 60).add(this.tmpB.set(0, 0.35, 0));
    this.snap(p, l, camera);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 11. Cinematic: slow dolly shots
  private cineCam(dt: number, camera: THREE.PerspectiveCamera, focus: CarPose, fov: { v: number }): void {
    this.cineTimer -= dt;
    if (this.cineTimer <= 0) {
      this.cineShot = (this.cineShot + 1) % 3;
      this.cineDur = 6 + Math.random() * 4;
      this.cineTimer = this.cineDur;
      const nrm = this.tmpB.set(-focus.dir.z, 0, focus.dir.x);
      if (this.cineShot === 0) {
        // low sweep alongside
        this.cineStart.copy(focus.pos).addScaledVector(nrm, 20).addScaledVector(focus.dir, -30).setY(2);
        this.cineEnd.copy(focus.pos).addScaledVector(nrm, 24).addScaledVector(focus.dir, 40).setY(3.5);
      } else if (this.cineShot === 1) {
        // crane rise behind
        this.cineStart.copy(focus.pos).addScaledVector(focus.dir, -40).setY(4);
        this.cineEnd.copy(focus.pos).addScaledVector(focus.dir, -55).setY(30);
      } else {
        // front tracking
        this.cineStart.copy(focus.pos).addScaledVector(focus.dir, 45).addScaledVector(nrm, 8).setY(2.2);
        this.cineEnd.copy(focus.pos).addScaledVector(focus.dir, 70).addScaledVector(nrm, -6).setY(3);
      }
      fov.v = 35;
    }
    const t = 1 - this.cineTimer / this.cineDur;
    const e = t * t * (3 - 2 * t); // smoothstep
    this.tmpA.lerpVectors(this.cineStart, this.cineEnd, e);
    this.tmpC.copy(focus.pos).setY(1);
    this.ease(this.tmpA, this.tmpC, 3.5, dt, camera);
    fov.v = 32;
  }

  // 12/13. Static-ish cams that pan to track the focus car
  private staticCam(
    dt: number, camera: THREE.PerspectiveCamera,
    pos: THREE.Vector3, home: THREE.Vector3, focus: CarPose, fov: number,
  ): void {
    const d = pos.distanceTo(focus.pos);
    this.tmpB.copy(d < 350 ? focus.pos : home).setY(1);
    this.ease(pos, this.tmpB, 10, dt, camera);
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 2);
    camera.updateProjectionMatrix();
  }

  // 14. Finish line: pans with leader
  private finishLineCam(dt: number, camera: THREE.PerspectiveCamera, poses: CarPose[]): void {
    const leader = [...poses].sort((a, b) => b.car.dist - a.car.dist)[0];
    const d = this.finishCam.pos.distanceTo(leader.pos);
    this.tmpB.copy(d < 400 ? leader.pos : this.finishCam.look).setY(0.9);
    this.ease(this.finishCam.pos, this.tmpB, 12, dt, camera);
  }
}
