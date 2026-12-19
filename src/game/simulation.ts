import { CarSpec, ControlInput, DamageState, TimePreset, UpgradeState, WorldBiome } from './types';

// Terrain elevation helper for uneven village/field roads
export function getTerrainHeight(x: number, z: number, biome: WorldBiome): number {
  if (biome === 'city' || biome === 'highway') return 0;
  if (biome === 'village') {
    const rolling =
      Math.sin(x * 0.018) * 2.1 +
      Math.cos(z * 0.015) * 1.85 +
      Math.sin((x + z) * 0.008) * 1.5;
    const micro = Math.sin(x * 0.14) * Math.cos(z * 0.12) * 0.14;
    return rolling + micro;
  }
  // field
  return Math.sin(x * 0.012) * 2.4 + Math.cos(z * 0.014) * 2.1 + Math.sin((x - z) * 0.007) * 0.9;
}

export function getTerrainNormal(
  x: number,
  z: number,
  biome: WorldBiome
): { nx: number; ny: number; nz: number } {
  if (biome === 'city' || biome === 'highway') {
    return { nx: 0, ny: 1, nz: 0 };
  }
  const eps = 1.1;
  const hL = getTerrainHeight(x - eps, z, biome);
  const hR = getTerrainHeight(x + eps, z, biome);
  const hD = getTerrainHeight(x, z - eps, biome);
  const hU = getTerrainHeight(x, z + eps, biome);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}

export function getUpgradedCarSpec(spec: CarSpec, upgrades: UpgradeState): CarSpec {
  const eng = Math.max(0, Math.min(5, upgrades.engine));
  const grip = Math.max(0, Math.min(5, upgrades.grip));
  const brk = Math.max(0, Math.min(5, upgrades.brakes));
  if (eng === 0 && grip === 0 && brk === 0) return spec;
  return {
    ...spec,
    topSpeedKmh: spec.topSpeedKmh * (1 + eng * 0.065),
    acceleration: spec.acceleration * (1 + eng * 0.095),
    grip: spec.grip * (1 + grip * 0.085),
    brakePower: spec.brakePower * (1 + brk * 0.1),
  };
}

export function evalQuadraticBezier(
  p0x: number,
  p0z: number,
  p1x: number,
  p1z: number,
  p2x: number,
  p2z: number,
  t: number
): { x: number; z: number; tx: number; tz: number } {
  const u = 1 - t;
  const x = u * u * p0x + 2 * u * t * p1x + t * t * p2x;
  const z = u * u * p0z + 2 * u * t * p1z + t * t * p2z;
  const tx = 2 * u * (p1x - p0x) + 2 * t * (p2x - p1x);
  const tz = 2 * u * (p1z - p0z) + 2 * t * (p2z - p1z);
  return { x, z, tx, tz };
}

// City layout constants (meters)
// Each chunk is a 96x96m square centered on a block, with roads along the edges!
// That way roads form an infinite seamless grid at x = n * CHUNK_SIZE and z = m * CHUNK_SIZE.
export const CHUNK_SIZE = 96;
export const ROAD_WIDTH = 18;
export const SIDEWALK_WIDTH = 4.5;
export const LANE_OFFSET = 4.1; // Right-hand lane center from road centerline
export const BLOCK_HALF = CHUNK_SIZE / 2 - ROAD_WIDTH / 2; // 39m
export const BUILDING_AREA_HALF = BLOCK_HALF - SIDEWALK_WIDTH; // 34.5m

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // radians, 0 = -Z (north), positive turns left (CCW in Y-up)
  angularVel: number;
  steerAngle: number; // -1..1 visual/input
  wheelSpin: number;
  pitch: number;
  roll: number;
  speed: number; // signed forward speed m/s
  rpm: number;
  gear: number; // -1 = reverse, 0 = neutral, 1..N
  driftFactor: number; // 0..1 lateral slip
  onGround: boolean;
}

export interface BuildingCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
  hasGlass: boolean;
}

export interface CollisionResult {
  collided: boolean;
  normalX: number;
  normalZ: number;
  penetration: number;
  impactSpeed: number;
  hitSide: 'front' | 'rear' | 'left' | 'right';
}

export interface TornadoState {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  strength: number;
  age: number;
  maxAge: number;
  phase: number;
}

// Deterministic hash PRNG for infinite city chunks
export function hash2D(cx: number, cz: number, salt = 0): number {
  let h = (cx * 374761393 + cz * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function createSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function emptyDamage(): DamageState {
  return {
    front: 0,
    rear: 0,
    left: 0,
    right: 0,
    windshield: 0,
    engine: 0,
    total: 0,
  };
}

export function createInitialVehicleState(x = 0, z = 0, heading = 0): VehicleState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading,
    angularVel: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    rpm: 900,
    gear: 1,
    driftFactor: 0,
    onGround: true,
  };
}

export function timePresetToHour(preset: TimePreset): number {
  switch (preset) {
    case 'dawn':
      return 6.6;
    case 'day':
      return 13.5;
    case 'sunset':
      return 18.6;
    case 'night':
      return 22.8;
  }
}

export function isNightHour(hour: number): number {
  // Returns 0 in bright daylight, 1 in full night, smooth transition during dusk/dawn
  const h = ((hour % 24) + 24) % 24;
  if (h >= 7.5 && h <= 17.5) return 0;
  if (h >= 20.0 || h <= 5.2) return 1;
  if (h > 17.5 && h < 20.0) return (h - 17.5) / 2.5;
  return 1 - (h - 5.2) / 2.3;
}

export function getTrafficLightState(
  interX: number,
  interZ: number,
  worldTime: number
): { ns: 'green' | 'yellow' | 'red'; ew: 'green' | 'yellow' | 'red' } {
  const offset = hash2D(interX, interZ, 99) * 16;
  const cycle = (worldTime + offset) % 18;
  if (cycle < 7) return { ns: 'green', ew: 'red' };
  if (cycle < 9) return { ns: 'yellow', ew: 'red' };
  if (cycle < 16) return { ns: 'red', ew: 'green' };
  return { ns: 'red', ew: 'yellow' };
}

export function stepVehiclePhysics(
  state: VehicleState,
  input: ControlInput,
  spec: CarSpec,
  damage: DamageState,
  wetness: number, // 0..1 reduces tire grip
  dt: number,
  groundY = 0
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  if (safeDt === 0) return;

  // Forward unit vector in world XZ (heading 0 -> -Z)
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  // Decompose velocity into local car frame
  let forwardVel = state.vx * fwdX + state.vz * fwdZ;
  let lateralVel = state.vx * rightX + state.vz * rightZ;

  // Smooth steering response scaled by speed
  const speedAbs = Math.abs(forwardVel);
  const speedFactor = Math.min(1, speedAbs / 3.5);
  const steerSensitivity = 1 / (1 + speedAbs * 0.032);
  const targetSteer = input.steer * (0.45 + 0.55 * steerSensitivity);
  const steerRate = Math.abs(targetSteer) > Math.abs(state.steerAngle) ? 7.5 : 10.5;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, steerRate * safeDt);

  // Engine damage reduces power slightly
  const powerHealth = Math.max(0.42, 1 - damage.engine * 0.55);
  const maxSpeedMs = (spec.topSpeedKmh / 3.6) * powerHealth;
  const wetGripMul = 1 - wetness * 0.24;
  const tireGrip = spec.grip * wetGripMul * (input.handbrake ? 0.32 : 1.0);

  // Longitudinal forces
  let accel = 0;
  if (input.throttle > 0) {
    const speedRatio = Math.max(0, forwardVel / maxSpeedMs);
    const torqueCurve = Math.max(0.18, 1 - speedRatio * speedRatio * 0.85);
    accel += input.throttle * spec.acceleration * powerHealth * torqueCurve;
  }

  if (input.brake > 0) {
    if (forwardVel > 0.7) {
      accel -= input.brake * spec.brakePower * (0.65 + 0.35 * wetGripMul);
    } else {
      // Smooth reverse gear
      const revMax = maxSpeedMs * 0.32;
      const revRatio = Math.max(0, -forwardVel / revMax);
      accel -= input.brake * spec.acceleration * 0.58 * Math.max(0.15, 1 - revRatio);
    }
  }

  if (input.handbrake) {
    const hbSign = forwardVel > 0.1 ? -1 : forwardVel < -0.1 ? 1 : 0;
    accel += hbSign * 14.5;
  }

  // Rolling resistance + aerodynamic drag
  const aeroDrag = 0.00055 * forwardVel * Math.abs(forwardVel);
  const rollingRes = (input.throttle === 0 && input.brake === 0 ? 1.45 : 0.35) * Math.sign(forwardVel);

  if (state.onGround) {
    forwardVel += (accel - aeroDrag - rollingRes) * safeDt;
    if (
      Math.abs(forwardVel) < 0.18 &&
      input.throttle === 0 &&
      input.brake === 0
    ) {
      forwardVel = 0;
    }
    forwardVel = Math.max(-maxSpeedMs * 0.35, Math.min(maxSpeedMs, forwardVel));

    // Lateral tire grip (allows controllable drifting when wet or handbraking)
    const latKill = (input.handbrake ? 2.4 : 8.8) * tireGrip;
    lateralVel -= lateralVel * Math.min(1, latKill * safeDt);

    // Steering angular velocity
    const dirSign = forwardVel >= -0.05 ? 1 : -1;
    const maxYawRate = 2.15 * tireGrip;
    const turnCurvature = (Math.tan(state.steerAngle * 0.56) * forwardVel) / (spec.wheelbase * 0.85);
    const targetYaw =
      Math.max(-maxYawRate, Math.min(maxYawRate, -turnCurvature)) *
      (input.handbrake ? 1.38 : 1.0) *
      Math.max(speedFactor, input.handbrake ? 0.45 * dirSign : 0);

    state.angularVel += (targetYaw - state.angularVel) * Math.min(1, 11 * safeDt);
    state.heading += state.angularVel * safeDt;

    // Drift factor for tire smoke / screech audio
    state.driftFactor = Math.min(
      1,
      Math.max(0, (Math.abs(lateralVel) - 2.0) / 8.0 + (input.handbrake && speedAbs > 4 ? 0.55 : 0))
    );
  } else {
    // Airborne drag
    forwardVel *= 1 - 0.15 * safeDt;
    lateralVel *= 1 - 0.15 * safeDt;
    state.heading += state.angularVel * safeDt;
    state.driftFactor = 0;
  }

  // Reconstruct world velocity from updated heading
  const newSin = Math.sin(state.heading);
  const newCos = Math.cos(state.heading);
  state.vx = -newSin * forwardVel + newCos * lateralVel;
  state.vz = -newCos * forwardVel - newSin * lateralVel;

  // Gravity & ground contact
  state.vy -= 18.5 * safeDt;
  state.x += state.vx * safeDt;
  state.y += state.vy * safeDt;
  state.z += state.vz * safeDt;

  if (state.y <= groundY) {
    state.y = groundY;
    if (state.vy < 0) state.vy = 0;
    state.onGround = true;
  } else if (state.y > groundY + 0.18) {
    state.onGround = false;
  }

  state.speed = forwardVel;
  state.wheelSpin += (forwardVel / spec.wheelRadius) * safeDt;

  // Chassis squat/dive pitch & cornering body roll
  const targetPitch = Math.max(-0.065, Math.min(0.065, -accel * 0.0028));
  const targetRoll = Math.max(-0.075, Math.min(0.075, state.angularVel * speedAbs * 0.0026));
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 9 * safeDt);
  state.roll += (targetRoll - state.roll) * Math.min(1, 9 * safeDt);

  // Automatic gearbox & RPM
  const kmh = Math.abs(forwardVel) * 3.6;
  if (forwardVel < -0.4) {
    state.gear = -1;
    state.rpm = 1200 + Math.min(1, kmh / 65) * (spec.maxRpm * 0.72 - 1200);
  } else if (kmh < 1.2 && input.throttle === 0) {
    state.gear = 0;
    state.rpm += (900 - state.rpm) * Math.min(1, 8 * safeDt);
  } else {
    const gearSpan = spec.topSpeedKmh / spec.gears;
    const rawGear = Math.floor(kmh / gearSpan) + 1;
    state.gear = Math.max(1, Math.min(spec.gears, rawGear));
    const gearFloor = (state.gear - 1) * gearSpan * 0.72;
    const frac = Math.max(0, Math.min(1, (kmh - gearFloor) / (gearSpan * 1.15)));
    const targetRpm = 1400 + frac * (spec.maxRpm - 1600) + input.throttle * 380;
    state.rpm += (Math.min(spec.maxRpm, targetRpm) - state.rpm) * Math.min(1, 10 * safeDt);
  }
}

export function resolveCircleVsAABB(
  x: number,
  z: number,
  radius: number,
  box: BuildingCollider,
  vx: number,
  vz: number,
  heading: number
): CollisionResult | null {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return null;

  let nx = 0;
  let nz = 0;
  let pen = 0;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    nz = dz / dist;
    pen = radius - dist;
  } else {
    // Inside box: push out along shallowest axis
    const left = Math.abs(x - box.minX);
    const right = Math.abs(box.maxX - x);
    const top = Math.abs(z - box.minZ);
    const bottom = Math.abs(box.maxZ - z);
    const minD = Math.min(left, right, top, bottom);
    if (minD === left) {
      nx = -1;
      pen = left + radius;
    } else if (minD === right) {
      nx = 1;
      pen = right + radius;
    } else if (minD === top) {
      nz = -1;
      pen = top + radius;
    } else {
      nz = 1;
      pen = bottom + radius;
    }
  }

  const impactSpeed = Math.max(0, -(vx * nx + vz * nz));

  // Determine which side of the car struck the obstacle
  const fwdX = -Math.sin(heading);
  const fwdZ = -Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const hitDotFwd = -(nx * fwdX + nz * fwdZ);
  const hitDotRight = -(nx * rightX + nz * rightZ);

  let hitSide: 'front' | 'rear' | 'left' | 'right' = 'front';
  if (Math.abs(hitDotFwd) >= Math.abs(hitDotRight)) {
    hitSide = hitDotFwd >= 0 ? 'front' : 'rear';
  } else {
    hitSide = hitDotRight >= 0 ? 'right' : 'left';
  }

  return {
    collided: true,
    normalX: nx,
    normalZ: nz,
    penetration: pen,
    impactSpeed,
    hitSide,
  };
}

export function applyImpactDamage(
  damage: DamageState,
  hitSide: 'front' | 'rear' | 'left' | 'right',
  impactSpeedMs: number,
  armorLevel = 0
): number {
  if (impactSpeedMs < 3.2) return 0;
  const armorMitigation = Math.max(0.35, 1 - armorLevel * 0.12);
  const severity = Math.min(0.62, (impactSpeedMs - 2.6) / 28) * armorMitigation;
  damage[hitSide] = Math.min(1, damage[hitSide] + severity);
  if (hitSide === 'front' && impactSpeedMs > 7) {
    damage.windshield = Math.min(1, damage.windshield + severity * 0.9);
    damage.engine = Math.min(1, damage.engine + severity * 0.65);
  } else if (impactSpeedMs > 12) {
    damage.windshield = Math.min(1, damage.windshield + severity * 0.35);
    damage.engine = Math.min(1, damage.engine + severity * 0.25);
  }
  damage.total = Math.min(
    1,
    damage.front * 0.34 +
      damage.rear * 0.2 +
      damage.left * 0.23 +
      damage.right * 0.23
  );
  return severity;
}

export function computeTornadoForce(
  tornado: TornadoState,
  x: number,
  y: number,
  z: number,
  mass: number
): { fx: number; fy: number; fz: number; inInfluence: boolean; dist: number } {
  if (!tornado.active) {
    return { fx: 0, fy: 0, fz: 0, inInfluence: false, dist: Infinity };
  }
  const dx = tornado.x - x;
  const dz = tornado.z - z;
  const dist = Math.hypot(dx, dz);
  const outerRadius = tornado.radius * 3.8;
  if (dist > outerRadius || dist < 0.001) {
    return { fx: 0, fy: 0, fz: 0, inInfluence: false, dist };
  }

  const nx = dx / dist;
  const nz = dz / dist;
  // Counter-clockwise tangential swirl
  const tx = -nz;
  const tz = nx;

  const falloff = Math.pow(1 - dist / outerRadius, 1.55);
  const massFactor = 1450 / Math.max(400, mass);
  const pull = tornado.strength * falloff * massFactor * (dist < tornado.radius * 0.55 ? -0.3 : 1.0);
  const swirl = tornado.strength * falloff * massFactor * 1.35;
  const lift =
    dist < tornado.radius * 1.5
      ? tornado.strength * falloff * massFactor * 1.05 * Math.max(0.2, 1 - y / 26)
      : 0;

  return {
    fx: nx * pull + tx * swirl,
    fy: lift,
    fz: nz * pull + tz * swirl,
    inInfluence: true,
    dist,
  };
}
