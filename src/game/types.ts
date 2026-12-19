export type GamePhase = 'title' | 'playing' | 'paused';

export type GameMode = 'sandbox' | 'realistic';

export type WorldBiome = 'city' | 'village' | 'field' | 'highway';

export type CameraMode = 'chase' | 'cockpit' | 'hood';

export type WeatherMode = 'clear' | 'rain' | 'storm' | 'fog';

export type TimePreset = 'dawn' | 'day' | 'sunset' | 'night';

export type CarId =
  | 'apex_gt'
  | 'veloce_rs'
  | 'tundra_x'
  | 'm_spec'
  | 'city_bus'
  | 'city_tram'
  | 'heli_x';

export interface BusRouteInfo {
  id: string;
  code: string;
  label: string;
  color: string;
}

export const BUS_ROUTES: BusRouteInfo[] = [
  { id: 'r04', code: '04', label: 'ПРОСПЕКТ', color: '#1d6fa5' },
  { id: 'r12', code: '12', label: 'ВОКЗАЛ', color: '#15803d' },
  { id: 'r27', code: '27', label: 'ПАРК', color: '#b45309' },
  { id: 'r45', code: '45', label: 'СЕЛО', color: '#7c2d12' },
  { id: 'r88', code: '88', label: 'ШОССЕ', color: '#4338ca' },
];

export const BIOME_LABELS: Record<WorldBiome, string> = {
  city: 'Город',
  village: 'Село',
  field: 'Поле',
  highway: 'Шоссе',
};

export interface UpgradeState {
  engine: number; // 0..5
  grip: number; // 0..5
  brakes: number; // 0..5
  armor: number; // 0..5
}

export const DEFAULT_UPGRADES: UpgradeState = {
  engine: 0,
  grip: 0,
  brakes: 0,
  armor: 0,
};

export interface CarSpec {
  id: CarId;
  name: string;
  category: string;
  description: string;
  color: string;
  accentColor: string;
  interiorColor: string;
  length: number;
  width: number;
  height: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelbase: number;
  trackWidth: number;
  groundClearance: number;
  hoodHeight: number;
  cabinHeight: number;
  cabinLength: number;
  cabinOffsetZ: number;
  topSpeedKmh: number;
  acceleration: number;
  brakePower: number;
  grip: number;
  mass: number;
  maxRpm: number;
  gears: number;
  spoiler: boolean;
  bodyStyle: 'coupe' | 'hyper' | 'suv' | 'sedan' | 'bus' | 'tram' | 'heli';
  eyeOffset: [number, number, number];
  isTransit?: boolean;
  isRail?: boolean;
  isAir?: boolean;
}

export const CAR_SPECS: Record<CarId, CarSpec> = {
  apex_gt: {
    id: 'apex_gt',
    name: 'Apex GT',
    category: 'Спорткупе',
    description: 'Точный задний привод, аэродинамический кузов',
    color: '#c92a2a',
    accentColor: '#1b1f26',
    interiorColor: '#1c1e24',
    length: 4.56,
    width: 1.98,
    height: 1.28,
    wheelRadius: 0.35,
    wheelWidth: 0.27,
    wheelbase: 2.68,
    trackWidth: 1.72,
    groundClearance: 0.14,
    hoodHeight: 0.72,
    cabinHeight: 0.56,
    cabinLength: 2.1,
    cabinOffsetZ: 0.14,
    topSpeedKmh: 285,
    acceleration: 16.2,
    brakePower: 28,
    grip: 1.1,
    mass: 1420,
    maxRpm: 8400,
    gears: 6,
    spoiler: true,
    bodyStyle: 'coupe',
    eyeOffset: [-0.38, 1.05, 0.18],
  },
  veloce_rs: {
    id: 'veloce_rs',
    name: 'Veloce RS',
    category: 'Гиперкар',
    description: 'Молниеносный разгон и прижимная сила',
    color: '#d97706',
    accentColor: '#111418',
    interiorColor: '#15171c',
    length: 4.7,
    width: 2.08,
    height: 1.15,
    wheelRadius: 0.36,
    wheelWidth: 0.31,
    wheelbase: 2.74,
    trackWidth: 1.82,
    groundClearance: 0.11,
    hoodHeight: 0.62,
    cabinHeight: 0.53,
    cabinLength: 1.95,
    cabinOffsetZ: -0.05,
    topSpeedKmh: 345,
    acceleration: 20.8,
    brakePower: 33,
    grip: 1.24,
    mass: 1290,
    maxRpm: 9200,
    gears: 7,
    spoiler: true,
    bodyStyle: 'hyper',
    eyeOffset: [-0.37, 0.96, 0.08],
  },
  tundra_x: {
    id: 'tundra_x',
    name: 'G-Class X',
    category: 'Гелик / Джип',
    description: 'Брутальный внедорожник для села, поля и трассы',
    color: '#1b2026',
    accentColor: '#111317',
    interiorColor: '#2c251f',
    length: 4.86,
    width: 2.08,
    height: 1.98,
    wheelRadius: 0.45,
    wheelWidth: 0.31,
    wheelbase: 2.9,
    trackWidth: 1.84,
    groundClearance: 0.28,
    hoodHeight: 1.14,
    cabinHeight: 0.84,
    cabinLength: 3.12,
    cabinOffsetZ: 0.42,
    topSpeedKmh: 235,
    acceleration: 13.6,
    brakePower: 27,
    grip: 1.06,
    mass: 2560,
    maxRpm: 6600,
    gears: 7,
    spoiler: false,
    bodyStyle: 'suv',
    eyeOffset: [-0.46, 1.66, 0.28],
  },
  m_spec: {
    id: 'm_spec',
    name: 'M-Spec Touring',
    category: 'Спортседан',
    description: 'Сбалансированный городской дрифт-седан',
    color: '#1e3a5f',
    accentColor: '#181c22',
    interiorColor: '#202228',
    length: 4.76,
    width: 1.94,
    height: 1.42,
    wheelRadius: 0.35,
    wheelWidth: 0.25,
    wheelbase: 2.82,
    trackWidth: 1.68,
    groundClearance: 0.16,
    hoodHeight: 0.8,
    cabinHeight: 0.62,
    cabinLength: 2.52,
    cabinOffsetZ: 0.18,
    topSpeedKmh: 265,
    acceleration: 14.3,
    brakePower: 26,
    grip: 1.02,
    mass: 1680,
    maxRpm: 7600,
    gears: 6,
    spoiler: false,
    bodyStyle: 'sedan',
    eyeOffset: [-0.39, 1.19, 0.22],
  },
  city_bus: {
    id: 'city_bus',
    name: 'Автобус 04',
    category: 'Автобус',
    description: 'Выбор маршрута, двери [O], посадка людей на остановках',
    color: '#1d6fa5',
    accentColor: '#171c22',
    interiorColor: '#2a3038',
    length: 10.6,
    width: 2.55,
    height: 3.15,
    wheelRadius: 0.52,
    wheelWidth: 0.32,
    wheelbase: 5.8,
    trackWidth: 2.15,
    groundClearance: 0.32,
    hoodHeight: 1.32,
    cabinHeight: 1.82,
    cabinLength: 9.8,
    cabinOffsetZ: 0,
    topSpeedKmh: 98,
    acceleration: 7.4,
    brakePower: 18,
    grip: 0.92,
    mass: 11200,
    maxRpm: 2800,
    gears: 6,
    spoiler: false,
    bodyStyle: 'bus',
    eyeOffset: [-0.74, 2.24, -4.15],
    isTransit: true,
  },
  city_tram: {
    id: 'city_tram',
    name: 'Трамвай T-4',
    category: 'Трамвай',
    description: 'Плавные стрелки по рельсам, остановки и хитбоксы',
    color: '#d97706',
    accentColor: '#181c22',
    interiorColor: '#252b34',
    length: 14.2,
    width: 2.5,
    height: 3.45,
    wheelRadius: 0.38,
    wheelWidth: 0.16,
    wheelbase: 8.4,
    trackWidth: 1.52,
    groundClearance: 0.28,
    hoodHeight: 1.35,
    cabinHeight: 2.1,
    cabinLength: 13.4,
    cabinOffsetZ: 0,
    topSpeedKmh: 88,
    acceleration: 8.2,
    brakePower: 16,
    grip: 1.0,
    mass: 28000,
    maxRpm: 4000,
    gears: 1,
    spoiler: false,
    bodyStyle: 'tram',
    eyeOffset: [-0.52, 2.28, -5.85],
    isTransit: true,
    isRail: true,
  },
  heli_x: {
    id: 'heli_x',
    name: 'Ми-Sky H1',
    category: 'Вертолёт',
    description: 'Полёт: [Пробел]/[Q] вверх, [Shift]/[Z] вниз, WASD',
    color: '#1e3a5f',
    accentColor: '#e2e8f0',
    interiorColor: '#1b2026',
    length: 9.2,
    width: 2.4,
    height: 3.1,
    wheelRadius: 0.2,
    wheelWidth: 0.1,
    wheelbase: 3.2,
    trackWidth: 2.1,
    groundClearance: 0.65,
    hoodHeight: 1.4,
    cabinHeight: 1.5,
    cabinLength: 3.4,
    cabinOffsetZ: -1.1,
    topSpeedKmh: 260,
    acceleration: 15,
    brakePower: 14,
    grip: 1.0,
    mass: 1950,
    maxRpm: 5400,
    gears: 1,
    spoiler: false,
    bodyStyle: 'heli',
    eyeOffset: [-0.38, 1.85, -1.95],
    isAir: true,
  },
};

export const CAR_ORDER: CarId[] = [
  'apex_gt',
  'veloce_rs',
  'tundra_x',
  'm_spec',
  'city_bus',
  'city_tram',
  'heli_x',
];

export const CAR_PAINTS: string[] = [
  '#c92a2a',
  '#d97706',
  '#1d6fa5',
  '#2b4c5c',
  '#e2e6ea',
  '#181c22',
  '#1d5e3a',
  '#6b21a8',
];

export interface WorldSettings {
  trafficDensity: number; // 0..26 active AI vehicles
  wetnessOverride: number | null; // null = weather-auto, 0..1 manual override
  showYellowLines: boolean;
  showTramRails: boolean;
  autoCycleTime: boolean;
  timeSpeed: number; // 0.2..4.0
  boardingEnabled: boolean;
}

export const DEFAULT_WORLD_SETTINGS: WorldSettings = {
  trafficDensity: 18,
  wetnessOverride: null,
  showYellowLines: true,
  showTramRails: true,
  autoCycleTime: false,
  timeSpeed: 1.0,
  boardingEnabled: true,
};

export interface DamageState {
  front: number;
  rear: number;
  left: number;
  right: number;
  windshield: number;
  engine: number;
  total: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  heading: number;
  kind: 'traffic' | 'tornado' | 'stop' | 'transit' | 'tram_stop';
}

export interface HudSnapshot {
  phase: GamePhase;
  gameMode: GameMode;
  biome: WorldBiome;
  money: number;
  upgrades: UpgradeState;
  busRouteId: string;
  speedKmh: number;
  altitudeM: number;
  rpm: number;
  maxRpm: number;
  gear: string;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timePreset: TimePreset;
  timeOfDay: number;
  autoCycleTime: boolean;
  carId: CarId;
  paintColor: string;
  headlightsOn: boolean;
  wipersOn: boolean;
  doorsOpen: boolean;
  passengersOnboard: number;
  nearbyStopName: string | null;
  damage: DamageState;
  tornadoActive: boolean;
  tornadoDistance: number;
  brokenWindows: number;
  distanceKm: number;
  steerAngle: number;
  gamepadConnected: boolean;
  gamepadName: string;
  virtualWheelEnabled: boolean;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  fps: number;
  blips: MinimapBlip[];
  chunkSize: number;
  roadWidth: number;
  settings: WorldSettings;
}

export interface ControlInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  horn: boolean;
  lift?: number; // -1..+1 helicopter collective
}
