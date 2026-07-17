// ============================================================
// F1 Race Simulator — Core Types
// ============================================================

export interface DriverStats {
  skill: number;          // 1-100 overall pace
  aggression: number;     // risk taking
  consistency: number;    // lap-to-lap variance
  overtake: number;       // attacking ability
  defending: number;      // defensive ability
  wetSkill: number;       // performance in rain
  pitStrategy: number;    // pit decision quality
  tyreManagement: number; // tyre wear preservation
  reliability: number;    // car reliability (DNF avoidance)
  drsEfficiency: number;  // DRS overtaking effectiveness
}

export interface CareerStats {
  races: number;
  wins: number;
  podiums: number;
  dnfs: number;
  poles: number;
  fastestLaps: number;
  points: number;
}

export interface Driver {
  id: string;
  name: string;
  shortName: string;      // 3-letter code
  number: number;
  team: string;
  country: string;        // flag emoji
  color: string;          // car paint hex
  stats: DriverStats;
  career: CareerStats;
}

export type TyreCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTER' | 'WET';

export interface TyreState {
  compound: TyreCompound;
  wear: number;   // 0 fresh -> 100 dead
  laps: number;   // laps on this set
}

export type WeatherType =
  | 'sunny' | 'cloudy' | 'light-rain' | 'heavy-rain'
  | 'sunset' | 'night' | 'dynamic';

export interface WeatherState {
  type: WeatherType;
  wetness: number;        // 0 dry -> 1 soaked
  rainIntensity: number;  // 0..1 visual rain
  temperature: number;    // celsius
  lightLevel: number;     // 0 night -> 1 day
  sunElevation: number;   // radians
  description: string;
}

export type FlagStatus =
  | 'GREEN' | 'YELLOW' | 'VSC' | 'SC' | 'RED' | 'CHECKERED' | 'NONE';

export type CarStatus =
  | 'grid' | 'racing' | 'pit-entry' | 'pit-lane' | 'pit-stop'
  | 'pit-exit' | 'finished' | 'dnf';

export interface PitStopRecord {
  lap: number;
  compound: TyreCompound;   // new compound
  duration: number;         // stationary seconds
  totalTimeLost: number;
}

export interface RaceMessage {
  id: number;
  time: number;
  kind: 'info' | 'overtake' | 'incident' | 'pit' | 'flag' | 'result';
  text: string;
}

export interface CarSim {
  driver: Driver;
  gridPos: number;

  // kinematics
  dist: number;             // total distance along track (m)
  lap: number;              // current lap (1-based)
  lapStartTime: number;
  lateral: number;          // -1..1 across track
  lateralTarget: number;
  speed: number;            // m/s
  y: number;                // vertical (airborne during crashes)

  // state
  status: CarStatus;
  dnfReason: string;
  tyre: TyreState;
  fuel: number;             // 0-100
  ers: number;              // 0-100
  ersDeploy: boolean;
  drsAvailable: boolean;
  drsActive: boolean;
  damage: number;           // 0-100 aero/mechanical damage

  // per-lap data
  lastLapTime: number;
  bestLapTime: number;
  sectorTimes: [number, number, number];
  bestSectors: [number, number, number];
  sectorStartTime: number;
  currentSector: number;

  // racecraft state
  attackTimer: number;      // >0 while attempting pass
  defendTimer: number;
  attackTargetId: string | null;
  spinTimer: number;
  punctureTimer: number;
  lockupTimer: number;
  incidentCooldown: number;

  // pit
  pitPlan: number[];        // planned stop laps
  nextCompound: TyreCompound;
  pitTimer: number;
  pitStops: PitStopRecord[];
  pitDist: number;          // distance into pit lane while pitting

  // scoring
  overtakes: number;
  positionsGained: number;
  finishTime: number;
  finishGap: number;
  position: number;
  prevPosition: number;
  lapPositions: number[];   // position at end of each lap
  luckFactor: number;       // re-rolled each lap: random pace swing so any car can surge or fade
}

export interface TrackDef {
  id: string;
  name: string;
  country: string;
  city: string;
  points: [number, number][];
  width: number;
  laps: number;
  character: 'highspeed' | 'technical' | 'street' | 'mixed';
  nightCapable: boolean;
  description: string;
}

export interface RaceConfig {
  track: TrackDef;
  drivers: Driver[];
  laps: number;
  weather: WeatherType;
  timeScale: number;
}

export interface RaceResult {
  position: number;
  driver: Driver;
  finishTime: number;
  gap: string;
  status: CarStatus;
  dnfReason: string;
  bestLap: number;
  pitStops: PitStopRecord[];
  overtakes: number;
  points: number;
  gridPos: number;
  tyre: TyreCompound;
}

export interface RaceResults {
  results: RaceResult[];
  fastestLap: { driverId: string; time: number } | null;
  driverOfTheDay: string;
  polePosition: string;
  totalTime: number;
  lapChart: number[][];      // lapChart[lap][posIndex] = driver index
  trackName: string;
  weatherDesc: string;
  totalOvertakes: number;
}

// Track geometry sample data produced by track builder
export interface TrackData {
  def: TrackDef;
  length: number;
  samples: number;
  // per-sample arrays
  px: Float32Array; pz: Float32Array;   // centerline
  nx: Float32Array; nz: Float32Array;   // left normal
  tx: Float32Array; tz: Float32Array;   // tangent
  curvature: Float32Array;
  speedLimit: Float32Array;             // base corner speed m/s
  dist: Float32Array;                   // cumulative distance
  sectors: [number, number];            // sector split distances (d1, d2)
  drsZones: [number, number][];         // [startDist, endDist]
  drsDetection: number[];
  pitEntry: number;                     // dist where pit lane begins
  pitExit: number;
  pitStopPoint: number;
  sampleDist: number;
}

export function emptyCareer(): CareerStats {
  return { races: 0, wins: 0, podiums: 0, dnfs: 0, poles: 0, fastestLaps: 0, points: 0 };
}

let uid = 0;
export function makeId(): string {
  return `d${Date.now().toString(36)}_${(uid++).toString(36)}`;
}