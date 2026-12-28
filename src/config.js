// SUMBI — The Breath of Jeju · tuning constants
// Everything numeric that shapes the game lives here.

export const DAY_DIVES = 5;

// Tide table — one per dive. level = sea-level offset (m), current = push strength,
// fog = underwater FogExp2 density (higher = murkier).
export const TIDES = [
  { en: 'Low Tide',    ko: '조금',    level: -0.6, current: 0.05, fog: 0.020 },
  { en: 'Rising Tide', ko: '오름',    level:  0.3, current: 0.55, fog: 0.024 },
  { en: 'High Tide',   ko: '만조',    level:  1.0, current: 0.30, fog: 0.028 },
  { en: 'Ebb',         ko: '지는 물', level:  0.2, current: 0.70, fog: 0.026 },
  { en: 'Great High',  ko: '큰 만조', level:  1.2, current: 0.45, fog: 0.030 },
];

// Harvest species. depthMin / depthMax refer to the MEAN sea level (y = 0).
export const KINDS = {
  abalone: { value: 10, pry: 0.8, clack: 520, depthMax: 20, color: 0x4a5a30, url: 'abalone' },
  conch:   { value:  7, pry: 0.9, clack: 380, depthMax: 16, color: 0xc9a26b, url: 'conch' },
  urchin:  { value: 14, pry: 1.4, clack: 260, depthMin: 12, color: 0x2a1b3a, url: 'urchin' },
};

export const ITEMS_PER_DIVE = 28;
export const JUVENILE_CHANCE = 0.30;
export const JUVENILE_PENALTY = -5;

export const BREATH = {
  max: 100,
  base: 2.1,          // %/s at the surface
  perMeter: 0.045,    // extra %/s per metre below 4 m
  depthFree: 4,       // metres of depth that cost nothing extra
  sprint: 1.6,        // multiplier while sprinting
  refill: 45,         // %/s at the surface
  heartAt: 25,        // heartbeat starts below this
};

// Sumbi rating zones (breath left when the surface breaks).
export const RATINGS = {
  golden:    { min: 20, max: 40,  mult: 1.5,  en: 'Golden Sumbi', ko: '황금 숨비' },
  edge:      { min: 0,  max: 20,  mult: 1.25, en: "Razor's Edge",  ko: '아슬아슬' },
  leisurely: { min: 40, max: 101, mult: 1.0,  en: 'Leisurely',     ko: '여유' },
};

// Where the tewak floats and where the day starts (mean sea level coordinates).
export const TEWAK = { x: 0, z: 6.0, radius: 1.0, bankRadius: 4.8 };
export const START = { x: 0, z: 11.4 };

export const PLAYER = {
  eyeAbove: 0.46,        // eye height above the surface while surfaced
  speed: 2.7,            // m/s swim
  sprintMult: 1.7,
  vertical: 2.1,
  drag: 3.0,
  minFloor: 0.55,
  bound: 62,             // soft radial boundary around origin
  fovAir: 68,
  fovWater: 78,
  lookSens: 0.0022,
  arrowTurn: 1.7,        // rad/s with arrow keys
  pitchMax: 1.45,
};

export const RANKS = [
  { max: 80,       en: 'First Breath',      ko: '첫 숨' },
  { max: 180,      en: 'Reef Runner',       ko: '물질꾼' },
  { max: 320,      en: 'Skilled Haenyeo',   ko: '상군 해녀' },
  { max: 480,      en: 'Master of the Tide', ko: '물때의 달인' },
  { max: Infinity, en: 'Legend of Sumbi',   ko: '숨비의 전설' },
];

export const COLORS = {
  fogAir: 0xcfe4ee,
  fogDeep: 0x0a4e63,
  skyTop: 0x2f7fc4,
  skyHorizon: 0xffd7a8,
  surfaceDeep: 0x0d4c5c,
  surfaceShallow: 0x2a9aa6,
};

export const BEST_KEY = 'sumbi-best-v1';
