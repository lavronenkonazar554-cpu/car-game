import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyImpactDamage,
  computeTornadoForce,
  createInitialVehicleState,
  emptyDamage,
  evalQuadraticBezier,
  getTerrainHeight,
  getTrafficLightState,
  getUpgradedCarSpec,
  hash2D,
  isNightHour,
  resolveCircleVsAABB,
  stepVehiclePhysics,
} from './simulation';
import { CAR_SPECS, DEFAULT_UPGRADES } from './types';

test('vehicle accelerates forward on throttle and brakes cleanly', () => {
  const car = createInitialVehicleState(0, 0, 0);
  const spec = CAR_SPECS.apex_gt;
  const damage = emptyDamage();

  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, handbrake: false, horn: false },
      spec,
      damage,
      0,
      1 / 60
    );
  }
  assert.ok(car.speed > 10, `Expected forward speed > 10 m/s, got ${car.speed}`);
  assert.ok(car.z < -4, 'Expected car to move north (-Z)');
  assert.ok(car.rpm > 1500, 'Expected RPM to climb');

  const speedBeforeBrake = car.speed;
  for (let i = 0; i < 30; i++) {
    stepVehiclePhysics(
      car,
      { throttle: 0, brake: 1, steer: 0, handbrake: false, horn: false },
      spec,
      damage,
      0,
      1 / 60
    );
  }
  assert.ok(car.speed < speedBeforeBrake - 5, 'Expected strong braking deceleration');
});

test('wet roads reduce lateral grip compared to dry roads', () => {
  const dryCar = createInitialVehicleState(0, 0, 0);
  const wetCar = createInitialVehicleState(0, 0, 0);
  dryCar.vz = -25;
  wetCar.vz = -25;
  dryCar.vx = 6;
  wetCar.vx = 6;

  const input = { throttle: 0.4, brake: 0, steer: 0, handbrake: false, horn: false };
  stepVehiclePhysics(dryCar, input, CAR_SPECS.apex_gt, emptyDamage(), 0, 0.05);
  stepVehiclePhysics(wetCar, input, CAR_SPECS.apex_gt, emptyDamage(), 1, 0.05);

  assert.ok(
    Math.abs(wetCar.vx) > Math.abs(dryCar.vx),
    'Wet road should preserve more lateral slip than dry road'
  );
});

test('building collision detects hit side and applies damage', () => {
  const box = {
    id: 'b1',
    minX: -5,
    maxX: 5,
    minZ: -15,
    maxZ: -5,
    height: 30,
    centerX: 0,
    centerZ: -10,
    width: 10,
    depth: 10,
    hasGlass: true,
  };
  const hit = resolveCircleVsAABB(0, -4.0, 1.5, box, 0, -18, 0);
  assert.ok(hit && hit.collided);
  assert.equal(hit.hitSide, 'front');
  assert.ok(hit.impactSpeed > 15);

  const damage = emptyDamage();
  const sev = applyImpactDamage(damage, hit.hitSide, hit.impactSpeed);
  assert.ok(sev > 0.3);
  assert.ok(damage.front > 0.3);
  assert.ok(damage.windshield > 0.1);
});

test('tornado vortex pulls and lifts nearby vehicles', () => {
  const tornado = {
    active: true,
    x: 20,
    z: 0,
    vx: 0,
    vz: 0,
    radius: 14,
    strength: 38,
    age: 0,
    maxAge: 60,
    phase: 0,
  };
  const nearForce = computeTornadoForce(tornado, 10, 0, 0, 1420);
  assert.equal(nearForce.inInfluence, true);
  assert.ok(nearForce.fx > 0, 'Should pull toward tornado center (+X)');
  assert.ok(nearForce.fy > 0, 'Should lift near tornado core');

  const farForce = computeTornadoForce(tornado, 200, 0, 200, 1420);
  assert.equal(farForce.inInfluence, false);
});

test('day/night factor, hash PRNG, and traffic lights are deterministic', () => {
  assert.equal(isNightHour(13), 0);
  assert.equal(isNightHour(23), 1);
  const dusk = isNightHour(18.75);
  assert.ok(dusk > 0 && dusk < 1);
  assert.equal(hash2D(3, -5, 1), hash2D(3, -5, 1));
  const tl = getTrafficLightState(0, 0, 2);
  assert.ok(['green', 'yellow', 'red'].includes(tl.ns));
  assert.ok(['green', 'yellow', 'red'].includes(tl.ew));
});

test('terrain height produces flat city/highway and hilly village/field', () => {
  assert.equal(getTerrainHeight(42, -17, 'city'), 0);
  assert.equal(getTerrainHeight(42, -17, 'highway'), 0);
  const v1 = getTerrainHeight(0, 0, 'village');
  const v2 = getTerrainHeight(85, 60, 'village');
  assert.notEqual(v1, v2, 'Village roads should undulate');
  const f1 = getTerrainHeight(0, 0, 'field');
  const f2 = getTerrainHeight(110, 75, 'field');
  assert.notEqual(f1, f2, 'Field terrain should roll smoothly');
});

test('bezier rail turn interpolates smoothly and upgrades scale car specs', () => {
  const start = evalQuadraticBezier(0, 12, 0, 0, 12, 0, 0);
  const mid = evalQuadraticBezier(0, 12, 0, 0, 12, 0, 0.5);
  const end = evalQuadraticBezier(0, 12, 0, 0, 12, 0, 1);
  assert.equal(start.x, 0);
  assert.equal(start.z, 12);
  assert.equal(mid.x, 3);
  assert.equal(mid.z, 3);
  assert.equal(end.x, 12);
  assert.equal(end.z, 0);

  const base = CAR_SPECS.apex_gt;
  const upgraded = getUpgradedCarSpec(base, { ...DEFAULT_UPGRADES, engine: 4, grip: 3, brakes: 2 });
  assert.ok(upgraded.topSpeedKmh > base.topSpeedKmh);
  assert.ok(upgraded.acceleration > base.acceleration);
  assert.ok(upgraded.grip > base.grip);
  assert.ok(upgraded.brakePower > base.brakePower);
});
