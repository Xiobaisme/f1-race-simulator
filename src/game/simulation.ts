// ============================================================
// Race Simulation Engine — fully automatic AI racing
// ============================================================
import type {
  CarSim, Driver, FlagStatus, RaceConfig, RaceResults, RaceMessage,
  TrackData, TyreCompound, WeatherState, RaceResult,
} from './types';
import { TYRE_COLORS } from './data';

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const MOVE_NAMES = ['Slipstream Pass', 'DRS Attack', 'Divebomb', 'Late Braking', 'Side by Side',
  'Wheel to Wheel', 'Defend Inside', 'Switchback', 'Cutback', 'Block Pass'];

interface TyreProps { grip: number; wearRate: number; minWet: number; maxWet: number; }
const TYRES: Record<TyreCompound, TyreProps> = {
  SOFT:   { grip: 1.045, wearRate: 1.55, minWet: 0, maxWet: 0.25 },
  MEDIUM: { grip: 1.02,  wearRate: 1.0,  minWet: 0, maxWet: 0.3 },
  HARD:   { grip: 0.995, wearRate: 0.62, minWet: 0, maxWet: 0.35 },
  INTER:  { grip: 1.0,   wearRate: 1.15, minWet: 0.22, maxWet: 0.75 },
  WET:    { grip: 1.0,   wearRate: 1.3,  minWet: 0.6, maxWet: 2 },
};

export interface EngineCallbacks {
  onMessage: (m: RaceMessage) => void;
  onLapComplete: (car: CarSim) => void;
  onIncidentFX: (car: CarSim, kind: 'lockup' | 'spin' | 'crash' | 'puncture') => void;
}

let msgId = 0;

export class RaceEngine {
  config: RaceConfig;
  track: TrackData;
  cars: CarSim[] = [];
  time = 0;
  status: 'prestart' | 'lights' | 'racing' | 'finished' = 'prestart';
  flag: FlagStatus = 'NONE';
  weather: WeatherState;
  laps: number;
  messages: RaceMessage[] = [];
  fastestLap: { driverId: string; time: number } | null = null;
  bestSectors: [number, number, number] = [Infinity, Infinity, Infinity];
  leaderLap = 1;
  lapChart: number[][] = [];
  cb: EngineCallbacks;

  // start sequence
  lightsOut = 0;      // time when lights go out
  startTimer = 0;
  lightsCount = 0;

  // safety car
  scActive = false;
  scTimer = 0;
  scLapsLeft = 0;
  vscActive = false;
  vscTimer = 0;
  redActive = false;
  redTimer = 0;

  // weather dynamics
  weatherTimer = 20;
  wetTarget = 0;

  finishedCount = 0;
  afterFinishTimer = 0;
  results: RaceResults | null = null;

  constructor(config: RaceConfig, track: TrackData, cb: EngineCallbacks) {
    this.config = config;
    this.track = track;
    this.laps = config.laps;
    this.cb = cb;

    this.weather = this.initWeather(config.weather);
    this.wetTarget = this.weather.wetness;

    // qualifying: grid order — mostly random so any car can start anywhere
    const qualy = config.drivers.map((d, i) => ({
      i, score: d.stats.skill * 0.1 + d.stats.consistency * 0.05 + Math.random() * 100,
    }));
    qualy.sort((a, b) => b.score - a.score);

    this.cars = config.drivers.map((d, idx) => this.makeCar(d, idx));
    // assign grid positions
    const gridOrdered = qualy.map(q => this.cars[q.i]);
    gridOrdered.forEach((c, pos) => {
      c.gridPos = pos + 1;
      c.position = pos + 1;
      c.prevPosition = pos + 1;
      // grid slots behind start line
      c.dist = this.track.length - 60 - pos * 9 - Math.floor(pos / 2) * 2;
      c.lateral = (pos % 2 === 0 ? -0.45 : 0.45);
      c.lateralTarget = c.lateral;
    });
    // reorder cars array by grid for stable indexing
    this.cars = gridOrdered;

    // plan pit strategies
    for (const car of this.cars) this.planStrategy(car);

    // start timing
    this.startTimer = 3.0; // formation pause
    this.lightsOut = this.startTimer + 5 + Math.random() * 1.2; // 5 lights + random hold

    this.say('info', `Race at ${config.track.name} — ${this.laps} laps, ${this.cars.length} drivers`);
    this.say('info', `${this.weather.description}`);
  }

  private makeCar(d: Driver, idx: number): CarSim {
    const isWet = this.weather.wetness > 0.3;
    const startCompound: TyreCompound = isWet
      ? (this.weather.wetness > 0.6 ? 'WET' : 'INTER')
      : (['SOFT', 'MEDIUM', 'MEDIUM', 'HARD'][idx % 4] as TyreCompound);
    return {
      driver: d, gridPos: idx + 1,
      dist: 0, lap: 1, lapStartTime: 0, lateral: 0, lateralTarget: 0, speed: 0, y: 0,
      status: 'grid', dnfReason: '',
      tyre: { compound: startCompound, wear: 0, laps: 0 },
      fuel: 100, ers: 100, ersDeploy: false,
      drsAvailable: false, drsActive: false, damage: 0,
      lastLapTime: 0, bestLapTime: Infinity,
      sectorTimes: [0, 0, 0], bestSectors: [Infinity, Infinity, Infinity],
      sectorStartTime: 0, currentSector: 0,
      attackTimer: 0, defendTimer: 0, attackTargetId: null,
      spinTimer: 0, punctureTimer: 0, lockupTimer: 0, incidentCooldown: 2,
      pitPlan: [], nextCompound: 'MEDIUM', pitTimer: 0, pitStops: [], pitDist: 0,
      overtakes: 0, positionsGained: 0, finishTime: 0, finishGap: 0,
      position: idx + 1, prevPosition: idx + 1, lapPositions: [],
      luckFactor: 0.82 + Math.random() * 0.36,
    };
  }

  private planStrategy(car: CarSim): void {
    const s = car.driver.stats;
    const laps = this.laps;
    // tyre life estimate: softer wears faster; tyreManagement extends
    const stopsBase = laps <= 6 ? 1 : laps <= 12 ? 1 + Math.round(Math.random()) : 2;
    const variance = (100 - s.pitStrategy) / 100;
    const stops = Math.max(1, Math.min(3, stopsBase + (Math.random() < variance * 0.35 ? 1 : 0)));
    car.pitPlan = [];
    for (let i = 1; i <= stops; i++) {
      const frac = i / (stops + 1);
      const jitter = (Math.random() - 0.5) * 0.12 * (1 + variance);
      car.pitPlan.push(Math.max(2, Math.round(laps * (frac + jitter))));
    }
    const drySeq: TyreCompound[] = car.tyre.compound === 'SOFT' ? ['MEDIUM', 'HARD']
      : car.tyre.compound === 'MEDIUM' ? ['SOFT', 'HARD'] : ['SOFT', 'MEDIUM'];
    car.nextCompound = drySeq[0];
  }

  private initWeather(type: string): WeatherState {
    switch (type) {
      case 'cloudy':
        return { type: 'cloudy', wetness: 0, rainIntensity: 0, temperature: 18, lightLevel: 0.7, sunElevation: 1.0, description: 'Overcast skies, 18°C' };
      case 'light-rain':
        return { type: 'light-rain', wetness: 0.45, rainIntensity: 0.35, temperature: 14, lightLevel: 0.55, sunElevation: 0.9, description: 'Light rain, 14°C — damp track' };
      case 'heavy-rain':
        return { type: 'heavy-rain', wetness: 0.9, rainIntensity: 1, temperature: 12, lightLevel: 0.45, sunElevation: 0.8, description: 'Heavy rain, 12°C — standing water' };
      case 'sunset':
        return { type: 'sunset', wetness: 0, rainIntensity: 0, temperature: 24, lightLevel: 0.5, sunElevation: 0.12, description: 'Golden hour, 24°C' };
      case 'night':
        return { type: 'night', wetness: 0, rainIntensity: 0, temperature: 22, lightLevel: 0.12, sunElevation: -0.2, description: 'Night race under floodlights, 22°C' };
      case 'dynamic':
        return { type: 'dynamic', wetness: Math.random() < 0.3 ? 0.4 : 0, rainIntensity: 0, temperature: 19, lightLevel: 0.75, sunElevation: 1.0, description: 'Changeable conditions, 19°C' };
      default:
        return { type: 'sunny', wetness: 0, rainIntensity: 0, temperature: 28, lightLevel: 1, sunElevation: 1.1, description: 'Sunny, 28°C — perfect conditions' };
    }
  }

  say(kind: RaceMessage['kind'], text: string): void {
    const m: RaceMessage = { id: msgId++, time: this.time, kind, text };
    this.messages.push(m);
    if (this.messages.length > 60) this.messages.shift();
    this.cb.onMessage(m);
  }

  // ---------------- main update ----------------
  update(dtReal: number, timeScale: number): void {
    if (this.results) return;
    let simDt = dtReal * timeScale;
    // clamp huge frames
    if (simDt > 1.5) simDt = 1.5;
    const steps = Math.max(1, Math.ceil(simDt / 0.05));
    const h = simDt / steps;
    for (let i = 0; i < steps; i++) this.step(h);
  }

  private step(dt: number): void {
    this.time += dt;

    // ---- start sequence ----
    if (this.status === 'prestart' || this.status === 'lights') {
      if (this.status === 'prestart' && this.time > this.startTimer) {
        this.status = 'lights';
        this.lightsCount = 1;
        this.say('flag', '🔴 Lights on — formation complete');
      } else if (this.status === 'lights') {
        const t = this.time - this.startTimer;
        const want = Math.min(5, Math.floor(t) + 1);
        if (want > this.lightsCount && this.lightsCount < 5) this.lightsCount = want;
        if (this.time > this.lightsOut) {
          this.status = 'racing';
          this.flag = 'GREEN';
          for (const c of this.cars) {
            c.status = 'racing';
            c.lapStartTime = this.time;
            c.sectorStartTime = this.time;
          }
          this.say('flag', '🟢 LIGHTS OUT AND AWAY WE GO!');
        }
      }
      return; // cars stationary on grid
    }

    // ---- weather dynamics ----
    if (this.weather.type === 'dynamic') {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 25 + Math.random() * 40;
        const r = Math.random();
        if (r < 0.3) this.wetTarget = Math.min(1, this.wetTarget + 0.3 + Math.random() * 0.4);
        else if (r < 0.65) this.wetTarget = Math.max(0, this.wetTarget - 0.35 - Math.random() * 0.4);
        if (this.wetTarget > 0.65 && this.weather.wetness <= 0.65) this.say('info', '🌧️ Rain is falling — track getting wet!');
        if (this.wetTarget < 0.25 && this.weather.wetness >= 0.4) this.say('info', '☀️ Track is drying out');
      }
      this.weather.wetness += (this.wetTarget - this.weather.wetness) * Math.min(1, dt * 0.04);
      this.weather.rainIntensity = Math.max(0, (this.weather.wetness - 0.25)) * 1.4;
    }

    // ---- safety car / red flag timers ----
    if (this.redActive) {
      this.redTimer -= dt;
      if (this.redTimer <= 0) {
        this.redActive = false;
        this.scActive = true;
        this.scLapsLeft = 1;
        this.flag = 'SC';
        this.say('flag', '🔴➡️🟡 Red flag lifted — Safety Car restart procedure');
      }
      // cars stopped
      return;
    }
    if (this.scActive) {
      this.scTimer += dt;
      if (this.scTimer > 45 && this.scLapsLeft <= 0) {
        this.scActive = false;
        this.flag = 'GREEN';
        this.say('flag', '🟢 Safety Car in this lap — GREEN FLAG!');
      }
    }
    if (this.vscActive) {
      this.vscTimer -= dt;
      if (this.vscTimer <= 0) {
        this.vscActive = false;
        if (!this.scActive) this.flag = 'GREEN';
        this.say('flag', '🟢 VSC ending — back to racing');
      }
    }

    // ---- classification: finished by time, then on-track by dist ----
    const classified = [...this.cars].sort((a, b) => {
      const af = a.status === 'finished' ? 1 : 0;
      const bf = b.status === 'finished' ? 1 : 0;
      if (af !== bf) return bf - af; // finished first
      if (af && bf) return a.finishTime - b.finishTime;
      return b.dist - a.dist;
    });
    classified.forEach((c, i) => {
      c.prevPosition = c.position;
      c.position = i + 1;
    });
    // traffic ordering excludes stationary/done cars
    const running = this.cars.filter(c => c.status !== 'dnf' && c.status !== 'finished');
    running.sort((a, b) => b.dist - a.dist);

    const leader = running[0];
    if (leader) this.leaderLap = leader.lap;

    // ---- per-car update ----
    for (let i = 0; i < running.length; i++) {
      const car = running[i];
      const ahead = i > 0 ? running[i - 1] : null;
      this.updateCar(car, ahead, dt);
    }

    // ---- record lap chart ----
    if (leader && leader.lap > this.lapChart.length && leader.lap <= this.laps + 1) {
      this.lapChart.push(running.map(c => this.cars.indexOf(c)));
    }

    // ---- finish detection ----
    if (leader && leader.status === 'finished' && this.flag !== 'CHECKERED') {
      this.flag = 'CHECKERED';
      this.say('flag', `🏁 CHECKERED FLAG — ${leader.driver.name} WINS!`);
    }
    if (this.flag === 'CHECKERED') {
      this.afterFinishTimer += dt;
      const allDone = running.every(c => c.status === 'finished');
      if (allDone || this.afterFinishTimer > 40) {
        this.computeResults();
      }
    }
  }

  // ---------------- per-car physics & AI ----------------
  private updateCar(car: CarSim, ahead: CarSim | null, dt: number): void {
    const tr = this.track;
    const s = car.driver.stats;
    if (car.status === 'finished' || car.status === 'dnf') {
      car.speed = Math.max(0, car.speed - 20 * dt);
      if (car.status === 'finished') car.dist += car.speed * dt;
      return;
    }

    // ---- grip & pace factors ----
    const wet = this.weather.wetness;
    const tyre = TYRES[car.tyre.compound];
    // tyre grip falls with wear (cliff after 80)
    const wearPenalty = car.tyre.wear < 70 ? car.tyre.wear * 0.0006 : 0.042 + (car.tyre.wear - 70) * 0.004;
    // wetness mismatch penalty
    let wetPenalty = 0;
    if (wet > tyre.maxWet) wetPenalty = Math.min(0.45, (wet - tyre.maxWet) * 1.1);
    else if (wet < tyre.minWet) wetPenalty = Math.min(0.35, (tyre.minWet - wet) * 1.0) + (car.tyre.compound === 'INTER' || car.tyre.compound === 'WET' ? 0.06 : 0);
    const wetSkillFactor = wet > 0.2 ? 0.95 + (s.wetSkill / 100) * 0.08 : 1;
    const skillFactor = 0.97 + (s.skill / 100) * 0.03;
    const consistJitter = 1 + (Math.sin(this.time * 0.7 + car.gridPos * 9) * 0.004 * (1.2 - s.consistency / 100));
    const damageFactor = 1 - car.damage * 0.0035;
    const fuelFactor = 1 - (car.fuel / 100) * 0.028; // heavier = slower
    const grip = (tyre.grip - wearPenalty - wetPenalty) * wetSkillFactor * skillFactor * damageFactor * consistJitter * car.luckFactor;

    // base target speed from track
    const i0 = Math.floor(((car.dist % tr.length) + tr.length) % tr.length / tr.sampleDist) % tr.samples;
    let target = tr.speedLimit[i0] * grip * fuelFactor;

    // puncture: heavily limited
    if (car.punctureTimer > 0) target = Math.min(target, 32);
    if (car.spinTimer > 0) { car.spinTimer -= dt; target = Math.min(target, car.speed * 0.6); }
    if (car.lockupTimer > 0) car.lockupTimer -= dt;

    // ---- safety car / VSC pace ----
    const scSpeed = 38;
    if (this.scActive) {
      target = Math.min(target, scSpeed);
      // close up the field: allow slightly more if far behind ahead car
      if (ahead) {
        const gap = ahead.dist - car.dist;
        if (gap > 25) target = Math.min(tr.speedLimit[i0] * 0.55, scSpeed * 1.35);
        else if (gap < 12) target = Math.min(target, ahead.speed * 0.97);
      }
    } else if (this.vscActive) {
      target = Math.min(target, tr.speedLimit[i0] * 0.6 * grip);
    }

    // ---- traffic / overtake AI ----
    car.drsActive = false;
    if (ahead && !this.scActive && car.status === 'racing') {
      const gapM = ahead.dist - car.dist;
      const gapS = gapM / Math.max(10, ahead.speed);

      // DRS detection & zones
      let inZone = false;
      for (let zi = 0; zi < tr.drsZones.length; zi++) {
        const det = tr.drsDetection[zi];
        const [zs, ze] = tr.drsZones[zi];
        const lapDist = ((car.dist % tr.length) + tr.length) % tr.length;
        const aheadLapDist = ((ahead.dist % tr.length) + tr.length) % tr.length;
        if (lapDist >= zs && lapDist <= ze) {
          const wasCloseAtDet = gapS < 1.05 && aheadLapDist > det - 400;
          if (wasCloseAtDet && gapS < 1.4) inZone = true;
        }
      }
      car.drsAvailable = gapS < 1.05;
      if (inZone && car.drsAvailable) {
        car.drsActive = true;
        target *= 1 + 0.085 * (0.5 + s.drsEfficiency / 100);
      }

      // slipstream
      if (gapM < 45 && gapM > 6 && Math.abs(tr.curvature[i0]) < 0.0015) {
        target *= 1 + 0.045 * (1 - gapM / 45);
      }

      // following closely: aero wash limits corner speed
      if (gapM < 14 && Math.abs(tr.curvature[i0]) > 0.002) {
        target = Math.min(target, ahead.speed * (1 + gapM * 0.004));
      }

      // attack decision
      if (car.attackTimer <= 0 && gapS < 1.3 && car.status === 'racing') {
        const paceAdv = (this.carPace(car) - this.carPace(ahead));
        const drsBoost = car.drsActive ? 0.18 * (s.drsEfficiency / 100) : 0;
        const p = Math.max(0, 0.1 + paceAdv * 0.10 + drsBoost
          + (s.overtake - ahead.driver.stats.defending) * 0.0022
          + (s.aggression - 50) * 0.0012);
        if (Math.random() < p * dt * 2.2) {
          car.attackTimer = 3 + Math.random() * 2;
          car.attackTargetId = ahead.driver.id;
          ahead.defendTimer = 2.2;
          const move = MOVE_NAMES[Math.floor(Math.random() * MOVE_NAMES.length)];
          if (Math.random() < 0.75)
            this.say('overtake', `⚔️ ${car.driver.shortName} attempts ${move} on ${ahead.driver.shortName}`);
        }
      }
    }

    // attacking: pull alongside, small speed edge
    if (car.attackTimer > 0 && ahead) {
      car.attackTimer -= dt;
      const gapM = ahead.dist - car.dist;
      if (car.attackTargetId !== ahead.driver.id || gapM > 60) {
        car.attackTimer = 0;
      } else {
        target *= 1.012;
        // move to other side
        car.lateralTarget = ahead.lateral > 0 ? ahead.lateral - 0.55 : ahead.lateral + 0.55;
        car.lateralTarget = Math.max(-0.95, Math.min(0.95, car.lateralTarget));
        if (gapM < -8) { // pass complete
          car.attackTimer = 0;
          car.overtakes++;
          if (car.position < car.prevPosition) {
            this.say('overtake', `✅ ${car.driver.shortName} passes ${ahead.driver.shortName} for P${car.position}`);
          }
        } else if (car.attackTimer <= 0) {
          if (Math.random() < 0.22) this.triggerLockup(car);
        }
      }
    }
    // defending: cover inside
    if (car.defendTimer > 0) {
      car.defendTimer -= dt;
      car.lateralTarget = Math.sign(car.lateral || 1) * 0.6;
    }
    // return to racing line
    if (car.attackTimer <= 0 && car.defendTimer <= 0 && car.status === 'racing') {
      const wave = Math.sin(car.dist * 0.002 + car.gridPos * 2.4) * 0.18;
      car.lateralTarget = wave;
    }

    // avoid ramming: hard cap if extremely close behind
    if (ahead && ahead.status !== 'dnf') {
      const gapM = ahead.dist - car.dist;
      if (gapM < 7 && car.attackTimer <= 0) {
        target = Math.min(target, ahead.speed * (0.9 + gapM * 0.015));
      }
    }

    // ---- ERS ----
    car.ersDeploy = (car.attackTimer > 0 || car.defendTimer > 0 || !!(ahead && (ahead.dist - car.dist) < 25)) && car.ers > 5;
    if (car.ersDeploy) {
      car.ers = Math.max(0, car.ers - 6.5 * dt);
      target *= 1.012;
    } else {
      car.ers = Math.min(100, car.ers + (Math.abs(tr.curvature[i0]) > 0.003 ? 4.5 : 1.6) * dt);
    }

    // ---- pit stop logic ----
    this.updatePit(car, dt);

    if (car.status === 'pit-stop') {
      car.pitTimer -= dt;
      car.speed = Math.max(0, car.speed - 30 * dt);
      if (car.pitTimer <= 0) {
        car.status = 'pit-lane';
      }
    } else if (car.status === 'pit-lane' || car.status === 'pit-entry' || car.status === 'pit-exit') {
      target = Math.min(target, 22); // pit limiter
      car.lateralTarget = 2.45;
      const lapDist = ((car.dist % tr.length) + tr.length) % tr.length;
      if (car.status === 'pit-lane') {
        const dToStop = (tr.pitStopPoint - lapDist + tr.length) % tr.length;
        if (dToStop < 8 || dToStop > tr.length - 8) {
          car.status = 'pit-stop';
          const crew = car.driver.stats.pitStrategy;
          let stopT = 2.2 + Math.random() * 0.5;
          if (Math.random() < (100 - crew) / 220) {
            stopT += 2 + Math.random() * 6;
            this.say('pit', `🔧 SLOW PIT STOP for ${car.driver.shortName} — ${stopT.toFixed(1)}s!`);
          }
          car.pitTimer = stopT;
          this.performPitStop(car, stopT);
        }
      }
      if (lapDist > tr.pitExit && lapDist < tr.pitEntry - 500 && lapDist > 400) {
        if (car.status === 'pit-lane') {
          car.status = 'racing';
          car.lateralTarget = 0.3;
        }
      }
    } else {
      car.lateralTarget = Math.max(-1, Math.min(1, car.lateralTarget));
    }

    // ---- integrate speed ----
    const accel = target > car.speed
      ? (car.status === 'grid' ? 0 : 14 + 10 * skillFactor)
      : -34;
    car.speed += Math.max(-42 * dt, Math.min(16 * dt * (target > car.speed ? 1 : 0) + 0, 0)) * 0; // placeholder no-op
    const dv = target - car.speed;
    const maxA = target > car.speed ? (car.speed < 1 ? 13 : 11 + (s.skill / 100) * 4) : -36;
    car.speed += Math.max(-Math.abs(maxA) * dt, Math.min(Math.abs(maxA) * dt, dv));
    if (car.speed < 0) car.speed = 0;
    void accel;

    car.dist += car.speed * dt;

    // lateral approach
    const latRate = car.status === 'pit-lane' || car.status === 'pit-entry' ? 1.4 : 0.9;
    car.lateral += Math.max(-latRate * dt, Math.min(latRate * dt, car.lateralTarget - car.lateral));

    // ---- tyre wear & fuel ----
    const wearPerLap = 5.5 * tyre.wearRate * (1.25 - s.tyreManagement / 140);
    const wearPerM = wearPerLap / tr.length;
    car.tyre.wear = Math.min(100, car.tyre.wear + wearPerM * car.speed * dt * (wet > 0.3 && (car.tyre.compound === 'INTER' || car.tyre.compound === 'WET') ? 0.6 : 1));
    car.fuel = Math.max(0, car.fuel - (car.speed * dt / tr.length) * (100 / (this.laps + 1)));

    // ---- sectors / laps ----
    const lapDist = ((car.dist % tr.length) + tr.length) % tr.length;
    const [s1, s2] = tr.sectors;
    const sector = lapDist < s1 ? 0 : lapDist < s2 ? 1 : 2;
    if (sector !== car.currentSector) {
      const t = this.time - car.sectorStartTime;
      car.sectorTimes[car.currentSector] = t;
      if (t < car.bestSectors[car.currentSector]) car.bestSectors[car.currentSector] = t;
      if (t < this.bestSectors[car.currentSector]) this.bestSectors[car.currentSector] = t;
      car.currentSector = sector;
      car.sectorStartTime = this.time;
    }
    // lap completion: crossing start line
    if (car.dist >= car.lap * tr.length) {
      const lapTime = this.time - car.lapStartTime;
      if (car.lap > 1 || lapTime > 10) {
        car.lastLapTime = lapTime;
        if (lapTime < car.bestLapTime) car.bestLapTime = lapTime;
        if (lapTime > 20 && (!this.fastestLap || lapTime < this.fastestLap.time)) {
          this.fastestLap = { driverId: car.driver.id, time: lapTime };
          this.say('result', `🟣 FASTEST LAP: ${car.driver.name} — ${fmtTime(lapTime)}`);
        }
        car.tyre.laps++;
        car.lapPositions.push(car.position);
        this.cb.onLapComplete(car);
      }
      car.lap++;
      car.lapStartTime = this.time;
      car.sectorStartTime = this.time;
      car.currentSector = 0;
      car.sectorTimes = [0, 0, 0];
      car.luckFactor = 0.82 + Math.random() * 0.36;

      // finish?
      if (car.lap > this.laps) {
        car.status = 'finished';
        car.finishTime = this.time;
        this.finishedCount++;
      }
      this.evaluateTyreStrategy(car);
    }

    // ---- random incidents ----
    this.rollIncidents(car, ahead, dt);
  }

  private carPace(car: CarSim): number {
    const s = car.driver.stats;
    const tyre = TYRES[car.tyre.compound];
    return s.skill * 0.15 + tyre.grip * 40 - car.tyre.wear * 0.09 + s.wetSkill * this.weather.wetness * 0.2 + car.luckFactor * 30;
  }

  // ---------------- pit strategy ----------------
  private updatePit(car: CarSim, dt: number): void {
    void dt;
    if (car.status !== 'racing') return;
    const tr = this.track;
    const lapDist = ((car.dist % tr.length) + tr.length) % tr.length;

    const wantsPit =
      (car.pitPlan.length > 0 && car.lap >= car.pitPlan[0]) ||
      car.tyre.wear > 92 ||
      car.punctureTimer > 0 ||
      car.damage > 60;

    if (wantsPit && lapDist > tr.pitEntry && lapDist < tr.length - 30) {
      car.status = 'pit-entry';
      car.lateralTarget = 2.4;
      if (car.pitPlan.length > 0 && car.lap >= car.pitPlan[0]) car.pitPlan.shift();
      this.say('pit', `📦 ${car.driver.shortName} pits — ${car.punctureTimer > 0 ? 'PUNCTURE!' : car.tyre.wear > 90 ? 'tyres gone' : 'planned stop'}`);
    }
    if (car.status === 'pit-entry') {
      car.status = 'pit-lane';
    }
  }

  private performPitStop(car: CarSim, stopT: number): void {
    const prev = car.tyre.compound;
    const wet = this.weather.wetness;
    let next: TyreCompound;
    if (wet > 0.6) next = 'WET';
    else if (wet > 0.25) next = 'INTER';
    else {
      next = car.nextCompound;
      car.nextCompound = next === 'SOFT' ? 'MEDIUM' : next === 'MEDIUM' ? 'HARD' : 'SOFT';
    }
    car.tyre = { compound: next, wear: 0, laps: 0 };
    if (car.punctureTimer > 0) car.punctureTimer = 0;
    if (car.damage > 40) car.damage = 20;
    car.pitStops.push({
      lap: car.lap, compound: next, duration: stopT,
      totalTimeLost: stopT + 18,
    });
    this.say('pit', `🔧 ${car.driver.shortName}: ${prev} ➜ ${next} (${stopT.toFixed(1)}s)`);
  }

  private evaluateTyreStrategy(car: CarSim): void {
    if (car.status !== 'racing') return;
    const wet = this.weather.wetness;
    const c = car.tyre.compound;
    const s = car.driver.stats;
    const smart = s.pitStrategy / 100;
    if (wet > 0.62 && c !== 'WET' && Math.random() < 0.5 + smart * 0.5) {
      car.pitPlan.unshift(car.lap + (Math.random() < smart ? 0 : 1));
    } else if (wet > 0.28 && wet <= 0.62 && (c === 'SOFT' || c === 'MEDIUM' || c === 'HARD') && Math.random() < 0.4 + smart * 0.5) {
      car.pitPlan.unshift(car.lap);
      this.say('pit', `🌧️ ${car.driver.shortName} coming in for INTERMEDIATES`);
    } else if (wet < 0.22 && (c === 'INTER' || c === 'WET') && Math.random() < 0.45 + smart * 0.5) {
      car.pitPlan.unshift(car.lap);
      this.say('pit', `☀️ ${car.driver.shortName} switches back to slicks`);
    }
  }

  // ---------------- incidents ----------------
  private rollIncidents(car: CarSim, ahead: CarSim | null, dt: number): void {
    if (car.status !== 'racing') return;
    car.incidentCooldown -= dt;
    if (car.incidentCooldown > 0) return;
    const s = car.driver.stats;
    const wet = this.weather.wetness;
    const traffic = ahead && (ahead.dist - car.dist) < 15 ? 1 : 0;

    const mechP = (1.02 - s.reliability / 100) * 0.000045 * dt * 60;
    if (Math.random() < mechP) {
      const engine = Math.random() < 0.4;
      this.dnf(car, engine ? 'Engine Failure' : 'Mechanical Failure');
      this.say('incident', `💨 ${engine ? 'ENGINE FAILURE' : 'Mechanical failure'} — ${car.driver.name} is OUT of the race`);
      return;
    }
    const punctP = (car.tyre.wear > 78 ? 0.00012 : 0.000015) * dt * 60;
    if (Math.random() < punctP && car.punctureTimer <= 0) {
      car.punctureTimer = 30;
      car.incidentCooldown = 6;
      this.say('incident', `🛞 PUNCTURE for ${car.driver.name}! Limping back to the pits`);
      this.cb.onIncidentFX(car, 'puncture');
      return;
    }
    const lockP = (0.00012 + s.aggression * 0.0000016 + car.tyre.wear * 0.0000012) * dt * 60;
    if (Math.random() < lockP) { this.triggerLockup(car); return; }
    const spinP = (0.00004 + wet * 0.0001 * (1.3 - s.wetSkill / 100) + s.aggression * 0.0000008) * dt * 60;
    if (Math.random() < spinP) {
      car.spinTimer = 2.5;
      car.speed *= 0.35;
      car.incidentCooldown = 8;
      this.say('incident', `🌀 ${car.driver.name} SPINS! Loses several positions`);
      this.cb.onIncidentFX(car, 'spin');
      return;
    }
    const crashP = (0.000011 + s.aggression * 0.0000005 + traffic * 0.00003 + wet * 0.00004 * (1.4 - s.wetSkill / 100)) * dt * 60;
    if (Math.random() < crashP) {
      const big = Math.random() < 0.45;
      if (big) {
        this.dnf(car, 'Crash');
        this.say('incident', `💥 BIG CRASH for ${car.driver.name}! Car destroyed`);
        this.cb.onIncidentFX(car, 'crash');
        const r = Math.random();
        if (r < 0.12 && !this.scActive) {
          this.redActive = true;
          this.redTimer = 18 + Math.random() * 12;
          this.flag = 'RED';
          this.say('flag', '🚩 RED FLAG! Race suspended — debris on track');
        } else if (r < 0.75 && !this.scActive) {
          this.scActive = true;
          this.scTimer = 0;
          this.scLapsLeft = 0;
          this.flag = 'SC';
          this.say('flag', '🟨 SAFETY CAR DEPLOYED');
        } else if (!this.scActive && !this.vscActive) {
          this.vscActive = true;
          this.vscTimer = 20;
          this.flag = 'VSC';
          this.say('flag', '🟨 Virtual Safety Car');
        }
      } else {
        car.damage = Math.min(100, car.damage + 25 + Math.random() * 25);
        car.speed *= 0.6;
        car.incidentCooldown = 10;
        this.say('incident', `💥 ${car.driver.name} makes contact — front wing damage`);
        this.cb.onIncidentFX(car, 'crash');
        if (!this.scActive && !this.vscActive && Math.random() < 0.3) {
          this.vscActive = true;
          this.vscTimer = 15;
          this.flag = 'VSC';
          this.say('flag', '🟨 VSC — debris needs clearing');
        }
      }
    }
  }

  private triggerLockup(car: CarSim): void {
    car.lockupTimer = 1.2;
    car.tyre.wear = Math.min(100, car.tyre.wear + 6);
    car.speed *= 0.82;
    car.incidentCooldown = 5;
    this.say('incident', `💨 ${car.driver.shortName} locks up — flat spot!`);
    this.cb.onIncidentFX(car, 'lockup');
  }

  private dnf(car: CarSim, reason: string): void {
    car.status = 'dnf';
    car.dnfReason = reason;
    car.speed *= 0.5;
  }

  // ---------------- results ----------------
  private computeResults(): void {
    this.status = 'finished';
    const order = [...this.cars].sort((a, b) => {
      if (a.status === 'finished' && b.status === 'finished') return a.finishTime - b.finishTime;
      if (a.status === 'finished') return -1;
      if (b.status === 'finished') return 1;
      if (a.status === 'dnf' && b.status === 'dnf') return b.dist - a.dist;
      if (a.status === 'dnf') return 1;
      if (b.status === 'dnf') return -1;
      return b.dist - a.dist;
    });
    const winner = order[0];
    const results: RaceResult[] = order.map((c, i) => {
      let gap: string;
      if (i === 0) gap = 'WINNER';
      else if (c.status === 'dnf') gap = 'DNF';
      else if (c.status === 'finished') gap = `+${(c.finishTime - winner.finishTime).toFixed(3)}s`;
      else {
        const lapsDown = winner.lap - c.lap;
        gap = lapsDown > 0 ? `+${lapsDown} LAP${lapsDown > 1 ? 'S' : ''}` : `+${((winner.dist - c.dist) / Math.max(30, c.speed)).toFixed(1)}s`;
      }
      let pts = i < POINTS.length ? POINTS[i] : 0;
      if (this.fastestLap && this.fastestLap.driverId === c.driver.id && i < 10) pts += 1;
      return {
        position: i + 1, driver: c.driver,
        finishTime: c.finishTime || this.time,
        gap, status: c.status, dnfReason: c.dnfReason,
        bestLap: c.bestLapTime, pitStops: c.pitStops,
        overtakes: c.overtakes, points: pts,
        gridPos: c.gridPos, tyre: c.tyre.compound,
      };
    });

    let dotd = results[0].driver.id, best = -1;
    for (const c of this.cars) {
      const gained = c.gridPos - c.position;
      const score = c.overtakes * 2 + Math.max(0, gained) * 1.5 + Math.random() * 6 + (c.status === 'finished' ? 3 : 0);
      if (score > best) { best = score; dotd = c.driver.id; }
    }

    const pole = [...this.cars].sort((a, b) => a.gridPos - b.gridPos)[0];

    this.results = {
      results,
      fastestLap: this.fastestLap,
      driverOfTheDay: dotd,
      polePosition: pole.driver.id,
      totalTime: winner.finishTime || this.time,
      lapChart: this.lapChart,
      trackName: this.config.track.name,
      weatherDesc: this.weather.description,
      totalOvertakes: this.cars.reduce((a, c) => a + c.overtakes, 0),
    };
  }
}

export function fmtTime(t: number): string {
  if (!isFinite(t) || t <= 0) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function fmtGap(t: number): string {
  return `+${t.toFixed(3)}`;
}

export { TYRE_COLORS };