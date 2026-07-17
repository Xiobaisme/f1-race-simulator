// ============================================================
// Data: Tracks, Teams, Driver pools, Weather
// ============================================================
import { emptyCareer, makeId } from './types';
import type { Driver, DriverStats, TrackDef } from './types';

// ---------------- TRACKS ----------------
// Points are [x,z] control points in meters, closed loop implied.

export const TRACKS: TrackDef[] = [
  {
    id: 'monza', name: 'Monza', country: 'Italy', city: 'Monza',
    character: 'highspeed', width: 13, laps: 10, nightCapable: false,
    description: 'Temple of Speed — long straights, heavy braking chicanes',
    points: [
      [0, 0], [60, -8], [200, -14], [420, -10], [600, 0], [700, 20],
      [760, 70], [780, 140], [760, 210], [700, 260], [620, 280],
      [560, 320], [540, 400], [560, 470], [620, 520], [720, 540],
      [830, 530], [900, 480], [940, 400], [930, 300], [880, 220],
      [820, 160], [740, 130], [660, 130], [560, 150], [440, 170],
      [300, 180], [160, 170], [80, 140], [20, 80], [-10, 40],
    ],
  },
  {
    id: 'silverstone', name: 'Silverstone', country: 'Great Britain', city: 'Silverstone',
    character: 'highspeed', width: 14, laps: 10, nightCapable: false,
    description: 'Fast flowing corners — Maggotts, Becketts, Chapel',
    points: [
      [0, 0], [120, -20], [260, -30], [380, -60], [440, -120],
      [430, -190], [380, -240], [300, -260], [230, -240], [180, -180],
      [170, -100], [200, -30], [260, 30], [340, 60], [440, 70],
      [540, 60], [620, 20], [680, -40], [760, -70], [860, -60],
      [940, -20], [980, 60], [970, 150], [920, 220], [840, 260],
      [740, 270], [640, 250], [560, 220], [470, 230], [380, 260],
      [280, 270], [180, 250], [100, 200], [40, 120], [10, 60],
    ],
  },
  {
    id: 'suzuka', name: 'Suzuka', country: 'Japan', city: 'Suzuka',
    character: 'technical', width: 13, laps: 10, nightCapable: false,
    description: 'Figure-of-eight flow — S Curves, Degner, Spoon, 130R',
    points: [
      [0, 0], [100, -15], [190, -50], [220, -110], [190, -170],
      [120, -200], [40, -190], [-20, -150], [-40, -90], [-10, -40],
      [60, -10], [150, 10], [240, 40], [300, 100], [320, 180],
      [300, 260], [250, 330], [230, 420], [260, 500], [330, 550],
      [430, 570], [530, 550], [610, 500], [650, 420], [640, 330],
      [590, 260], [520, 220], [470, 150], [460, 70], [420, 0],
      [340, -40], [240, -50], [140, -30], [60, 10], [20, 60], [0, 90],
      [-10, 120], [-30, 140], [-60, 130], [-70, 100], [-50, 60], [-20, 40],
    ],
  },
  {
    id: 'spa', name: 'Spa-Francorchamps', country: 'Belgium', city: 'Stavelot',
    character: 'highspeed', width: 14, laps: 8, nightCapable: false,
    description: 'Ardennes rollercoaster — Eau Rouge, Raidillon, Blanchimont',
    points: [
      [0, 0], [90, -10], [180, 10], [240, 60], [260, 130],
      [300, 190], [380, 220], [480, 230], [580, 210], [660, 160],
      [700, 90], [700, 10], [660, -60], [590, -100], [500, -110],
      [420, -90], [360, -40], [330, 30], [340, 110], [390, 180],
      [470, 230], [580, 260], [700, 270], [820, 250], [920, 200],
      [980, 120], [1000, 20], [980, -90], [920, -190], [830, -260],
      [720, -300], [600, -310], [480, -290], [370, -250], [280, -190],
      [220, -120], [180, -50], [120, 0], [60, 20],
    ],
  },
  {
    id: 'monaco', name: 'Monaco', country: 'Monaco', city: 'Monte Carlo',
    character: 'street', width: 10, laps: 14, nightCapable: false,
    description: 'The jewel — Casino Square, the Tunnel, the Hairpin',
    points: [
      [0, 0], [70, -5], [140, 10], [180, 50], [190, 100],
      [170, 150], [130, 190], [80, 200], [40, 180], [20, 140],
      [30, 100], [70, 80], [120, 90], [160, 120], [190, 170],
      [230, 210], [290, 230], [350, 220], [400, 190], [430, 140],
      [440, 90], [420, 40], [380, 10], [330, 0], [290, 20],
      [270, 60], [280, 110], [320, 150], [380, 170], [450, 170],
      [510, 150], [550, 110], [560, 60], [540, 10], [490, -30],
      [420, -50], [340, -50], [260, -40], [180, -30], [100, -20], [40, -10],
    ],
  },
  {
    id: 'interlagos', name: 'Interlagos', country: 'Brazil', city: 'São Paulo',
    character: 'mixed', width: 13, laps: 12, nightCapable: false,
    description: 'Anti-clockwise classic — Senna S, Descida do Lago',
    points: [
      [0, 0], [80, -15], [150, -50], [190, -110], [200, -180],
      [180, -250], [140, -300], [80, -320], [20, -300], [-20, -250],
      [-30, -180], [-10, -110], [40, -60], [120, -30], [210, -20],
      [300, -40], [370, -90], [400, -160], [390, -240], [340, -300],
      [260, -330], [170, -330], [90, -300], [30, -240], [0, -170],
      [0, -90], [30, -20], [90, 30], [170, 60], [260, 70],
      [350, 60], [430, 30], [480, -20], [490, -90], [460, -160],
      [400, -210], [320, -230], [240, -220], [170, -180], [120, -120],
      [90, -60], [50, -20],
    ],
  },
  {
    id: 'bahrain', name: 'Bahrain International', country: 'Bahrain', city: 'Sakhir',
    character: 'mixed', width: 14, laps: 12, nightCapable: true,
    description: 'Desert duel under floodlights — heavy braking zones',
    points: [
      [0, 0], [130, -5], [260, -10], [390, -30], [470, -80],
      [500, -150], [480, -220], [420, -270], [340, -290], [260, -280],
      [190, -240], [150, -180], [140, -110], [160, -40], [200, 20],
      [270, 60], [360, 80], [450, 80], [540, 60], [610, 20],
      [650, -40], [660, -120], [640, -200], [590, -270], [520, -320],
      [440, -340], [360, -330], [290, -290], [240, -230], [210, -160],
      [200, -90], [180, -30], [140, 20], [90, 50], [30, 40],
    ],
  },
  {
    id: 'imola', name: 'Imola', country: 'Italy', city: 'Imola',
    character: 'technical', width: 12, laps: 12, nightCapable: false,
    description: 'Old-school anti-clockwise — Tamburello, Acque Minerali',
    points: [
      [0, 0], [110, -20], [220, -40], [320, -80], [380, -150],
      [400, -230], [380, -310], [330, -370], [260, -400], [180, -400],
      [110, -370], [60, -310], [40, -240], [50, -170], [90, -110],
      [160, -70], [250, -50], [340, -50], [430, -80], [490, -140],
      [510, -220], [490, -300], [440, -370], [370, -410], [290, -420],
      [210, -400], [140, -350], [90, -280], [60, -200], [50, -120],
      [60, -50], [90, 10], [140, 50], [210, 70], [290, 70],
      [370, 50], [430, 10], [460, -40], [440, -90], [380, -120],
      [300, -120], [220, -90], [150, -50], [90, -10],
    ],
  },
  {
    id: 'qatar', name: 'Lusail International', country: 'Qatar', city: 'Lusail',
    character: 'highspeed', width: 13, laps: 12, nightCapable: true,
    description: 'Flowing desert night race — long main straight',
    points: [
      [0, 0], [150, -10], [300, -20], [440, -50], [530, -110],
      [570, -190], [560, -280], [510, -360], [440, -410], [360, -430],
      [280, -420], [210, -380], [160, -320], [140, -250], [150, -180],
      [190, -120], [260, -80], [350, -60], [440, -60], [520, -90],
      [580, -150], [600, -230], [580, -310], [530, -380], [460, -420],
      [380, -430], [300, -410], [230, -360], [180, -290], [150, -210],
      [140, -130], [150, -60], [180, 0], [230, 40], [300, 60],
      [380, 60], [450, 40], [500, 0], [520, -60], [500, -120],
      [450, -170], [380, -190], [300, -180], [220, -140], [150, -80], [90, -20],
    ],
  },
  {
    id: 'singapore', name: 'Marina Bay', country: 'Singapore', city: 'Singapore',
    character: 'street', width: 11, laps: 12, nightCapable: true,
    description: 'Bumpy night street circuit — 19 corners, no margin',
    points: [
      [0, 0], [90, -10], [170, 0], [230, 30], [260, 80],
      [250, 140], [210, 190], [150, 210], [90, 200], [50, 160],
      [40, 110], [60, 60], [100, 30], [160, 20], [220, 40],
      [270, 80], [300, 140], [300, 210], [270, 280], [220, 330],
      [150, 350], [80, 340], [30, 300], [10, 240], [20, 180],
      [60, 130], [130, 110], [200, 120], [270, 150], [340, 200],
      [400, 260], [450, 330], [470, 410], [460, 490], [420, 560],
      [360, 610], [280, 630], [200, 620], [130, 580], [80, 520],
      [50, 450], [40, 380], [60, 310], [100, 250], [160, 200],
      [240, 170], [330, 160], [410, 130], [470, 80], [500, 10],
      [490, -60], [440, -110], [370, -140], [290, -140], [210, -110], [140, -60], [70, -20],
    ],
  },
];

export function generateRandomTrack(): TrackDef {
  const n = 18 + Math.floor(Math.random() * 10);
  const pts: [number, number][] = [];
  const baseR = 350 + Math.random() * 250;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = baseR * (0.55 + Math.random() * 0.8);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const styles: TrackDef['character'][] = ['highspeed', 'technical', 'mixed', 'street'];
  const character = styles[Math.floor(Math.random() * styles.length)];
  return {
    id: 'random', name: 'Autodromo Aleatorio', country: 'Nowhere', city: 'Random City',
    character, width: 11 + Math.random() * 4, laps: 10,
    nightCapable: Math.random() > 0.5,
    description: 'Procedurally generated circuit — a new challenge every time',
    points: pts,
  };
}

// ---------------- TEAMS ----------------
export const TEAMS: { name: string; color: string }[] = [
  { name: 'Apex Racing', color: '#e10600' },
  { name: 'Silver Arrows', color: '#27f4d2' },
  { name: 'Scuderia Rossa', color: '#ff2800' },
  { name: 'Woking GP', color: '#ff8000' },
  { name: 'Enstone F1', color: '#0093cc' },
  { name: 'Faenza Squadra', color: '#6692ff' },
  { name: 'Silverstone Green', color: '#229971' },
  { name: 'Grove Heritage', color: '#64c4ff' },
  { name: 'Hinwil Motorsport', color: '#52e252' },
  { name: 'American Speed', color: '#b6babd' },
];

// ---------------- NAME POOL ----------------
const FIRST = ['Max', 'Lando', 'Charles', 'Oscar', 'George', 'Lewis', 'Fernando', 'Carlos',
  'Pierre', 'Esteban', 'Alex', 'Yuki', 'Liam', 'Nico', 'Oliver', 'Andrea', 'Gabriel',
  'Isack', 'Jack', 'Franco', 'Kimi', 'Valtteri', 'Daniel', 'Kevin', 'Lance', 'Logan',
  'Theo', 'Felipe', 'Marcus', 'Rio', 'Stoffel', 'Pascal', 'Jolyon', 'Sergey', 'Brendon'];
const LAST = ['Verstappen', 'Norris', 'Leclerc', 'Piastri', 'Russell', 'Hamilton', 'Alonso',
  'Sainz', 'Gasly', 'Ocon', 'Albon', 'Tsunoda', 'Lawson', 'Hulkenberg', 'Bearman',
  'Antonelli', 'Bortoleto', 'Hadjar', 'Doohan', 'Colapinto', 'Bottas', 'Ricciardo',
  'Magnussen', 'Stroll', 'Sargeant', 'Pourchaire', 'Drugovich', 'Ericsson', 'Haryanto',
  'Vandoorne', 'Wehrlein', 'Palmer', 'Sirotkin', 'Hartley', 'Vettel', 'Raikkonen',
  'Schumacher', 'Albers', 'Monteiro', 'Karthikeyan'];
const COUNTRIES = ['🇳🇱', '🇬🇧', '🇲🇨', '🇦🇺', '🇩🇪', '🇪🇸', '🇫🇷', '🇹🇭', '🇯🇵',
  '🇳🇿', '🇮🇹', '🇧🇷', '🇫🇮', '🇦🇷', '🇨🇦', '🇺🇸', '🇩🇰', '🇲🇽', '🇨🇳', '🇮🇩'];

function randStat(base: number, spread: number): number {
  return Math.max(20, Math.min(99, Math.round(base + (Math.random() - 0.5) * 2 * spread)));
}

export function randomStats(tier = 0.5): DriverStats {
  const b = 45 + tier * 50; // base 45-95
  return {
    skill: randStat(b, 8),
    aggression: randStat(40 + Math.random() * 50, 15),
    consistency: randStat(b, 12),
    overtake: randStat(b, 12),
    defending: randStat(b, 12),
    wetSkill: randStat(b, 15),
    pitStrategy: randStat(b, 10),
    tyreManagement: randStat(b, 10),
    reliability: randStat(70 + tier * 25, 10),
    drsEfficiency: randStat(b, 10),
  };
}

export function randomDriver(usedNumbers: Set<number>): Driver {
  const first = FIRST[Math.floor(Math.random() * FIRST.length)];
  const last = LAST[Math.floor(Math.random() * LAST.length)];
  const team = TEAMS[Math.floor(Math.random() * TEAMS.length)];
  let num = Math.floor(Math.random() * 98) + 2;
  while (usedNumbers.has(num)) num = Math.floor(Math.random() * 98) + 2;
  usedNumbers.add(num);
  const tier = Math.random();
  return {
    id: makeId(),
    name: `${first} ${last}`,
    shortName: last.slice(0, 3).toUpperCase(),
    number: num,
    team: team.name,
    country: COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)],
    color: team.color,
    stats: randomStats(tier),
    career: emptyCareer(),
  };
}

// A blank/empty driver slot — used when the user wants to fill everything
// in manually instead of getting a randomly generated driver.
export function blankDriver(usedNumbers: Set<number>): Driver {
  let num = 1;
  while (usedNumbers.has(num)) num++;
  usedNumbers.add(num);
  return {
    id: makeId(),
    name: '',
    shortName: '',
    number: num,
    team: TEAMS[0].name,
    country: COUNTRIES[0],
    color: CAR_COLORS[0],
    stats: {
      skill: 50, aggression: 50, consistency: 50, overtake: 50, defending: 50,
      wetSkill: 50, pitStrategy: 50, tyreManagement: 50, reliability: 50, drsEfficiency: 50,
    },
    career: emptyCareer(),
  };
}

// Roster made entirely of blank driver slots (no random generation).
export function emptyRoster(count = 2): Driver[] {
  const used = new Set<number>();
  const drivers: Driver[] = [];
  for (let i = 0; i < count; i++) drivers.push(blankDriver(used));
  return drivers;
}

// 20 distinct colors — one per car, independent of team, so every car is visually unique on track
const CAR_COLORS = [
  '#e10600', '#27f4d2', '#ff8000', '#0093cc', '#6692ff',
  '#229971', '#64c4ff', '#52e252', '#ffe600', '#ff2fb0',
  '#a259ff', '#ff5c5c', '#3ddc97', '#ffb703', '#4cc9f0',
  '#f72585', '#7209b7', '#43aa8b', '#f8961e', '#90be6d',
];

export function defaultRoster(count = 20): Driver[] {
  const used = new Set<number>();
  const drivers: Driver[] = [];
  // pair drivers into teams
  for (let i = 0; i < count; i++) {
    const d = randomDriver(used);
    if (i < TEAMS.length * 2) {
      const t = TEAMS[Math.floor(i / 2)];
      d.team = t.name;
    }
    d.color = CAR_COLORS[i % CAR_COLORS.length];
    // random stat tier — no longer biased toward earlier grid slots, keeps outcomes unpredictable
    d.stats = randomStats(0.5);
    drivers.push(d);
  }
  return drivers;
}

// ---------------- WEATHER ----------------
export const WEATHER_OPTIONS = [
  { id: 'sunny', name: 'Cerah', icon: '☀️', desc: 'Dry, hot, perfect grip' },
  { id: 'cloudy', name: 'Mendung', icon: '☁️', desc: 'Overcast, cooler track' },
  { id: 'light-rain', name: 'Hujan Ringan', icon: '🌦️', desc: 'Damp track, intermediates' },
  { id: 'heavy-rain', name: 'Hujan Deras', icon: '🌧️', desc: 'Standing water, full wets' },
  { id: 'sunset', name: 'Sunset', icon: '🌇', desc: 'Golden hour, low sun' },
  { id: 'night', name: 'Night Race', icon: '🌙', desc: 'Under the floodlights' },
  { id: 'dynamic', name: 'Dynamic Weather', icon: '🔄', desc: 'Conditions change during the race' },
] as const;

// ---------------- TYRES ----------------
export const TYRE_COLORS: Record<string, string> = {
  SOFT: '#e10600', MEDIUM: '#ffd12e', HARD: '#f0f0ec', INTER: '#39b54a', WET: '#0067ad',
};
export const TYRE_LETTER: Record<string, string> = {
  SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTER: 'I', WET: 'W',
};

// camera modes
export const CAMERA_MODES = [
  { id: 'tv', name: 'TV Broadcast', key: '1' },
  { id: 'helicopter', name: 'Helicopter', key: '2' },
  { id: 'drone', name: 'Drone', key: '3' },
  { id: 'side', name: 'Side Camera', key: '4' },
  { id: 'front', name: 'Front Camera', key: '5' },
  { id: 'rear', name: 'Rear Camera', key: '6' },
  { id: 'chase', name: 'Chase Camera', key: '7' },
  { id: 'cockpit', name: 'Cockpit', key: '8' },
  { id: 'halo', name: 'Halo Camera', key: '9' },
  { id: 'free', name: 'Free Camera', key: '0' },
  { id: 'cinematic', name: 'Cinematic', key: 'C' },
  { id: 'pitlane', name: 'Pit Lane', key: 'P' },
  { id: 'corner', name: 'Corner Camera', key: 'K' },
  { id: 'finish', name: 'Finish Line', key: 'F' },
] as const;

export type CameraModeId = typeof CAMERA_MODES[number]['id'];

// ---------------- persistence ----------------
const LS_KEY = 'f1sim_careers_v1';

export function loadCareers(): Record<string, Driver['career']> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch { return {}; }
}

export function saveCareers(c: Record<string, Driver['career']>): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(c)); } catch { /* ignore */ }
}