import * as THREE from 'three';
import {
  CHUNK_SIZE,
  computeTornadoForce,
  getTrafficLightState,
  LANE_OFFSET,
  ROAD_WIDTH,
  TornadoState,
} from './simulation';
import { SharedTextures } from './shaders';
import { TransitStop } from './cityBuilder';
import { BUS_ROUTES, WorldBiome } from './types';

export type TrafficClass = 'sedan' | 'coupe' | 'suv' | 'hatch' | 'taxi';

export interface TrafficCar {
  mesh: THREE.Group;
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  speed: number;
  targetSpeed: number;
  axis: 'ns' | 'ew';
  dir: 1 | -1;
  roadCoord: number;
  airborne: boolean;
  rotVelX: number;
  rotVelZ: number;
  braking: boolean;
  radius: number;
}

export interface AiTransitVehicle {
  kind: 'tram' | 'bus';
  mesh: THREE.Group;
  headMat: THREE.MeshStandardMaterial;
  brakeMat: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  heading: number;
  speed: number;
  maxSpeed: number;
  stopTimer: number;
  lastStopId: string;
}

export interface StationPassenger {
  mesh: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  stopId: string;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  heading: number;
  state: 'waiting' | 'boarding' | 'alighting' | 'onboard';
  targetX: number;
  targetZ: number;
  walkPhase: number;
  idlePhase: number;
}

const TRAFFIC_COLORS = [
  0xe2e8f0, 0x2c3748, 0x1e3a5f, 0x8b1e24, 0x1c4f3f, 0xc2651c, 0x141821, 0x5c6b7c, 0x5b21b6,
];
const JACKET_COLORS = [0x2563eb, 0xb91c1c, 0xd97706, 0x0d9488, 0xe2e8f0, 0x4f46e5, 0x334155, 0xbe185d];
const PANTS_COLORS = [0x1e293b, 0x334155, 0x44403c, 0x1e3a5f];
const SKIN_COLORS = [0xe0b695, 0xd0a07d, 0xbd8965, 0xe8c4a6];
const HAIR_COLORS = [0x1c1510, 0x4a3121, 0x825e38, 0x2e2a28];

const MAX_TRAFFIC_POOL = 26;

function createAiCarExtrude(cls: TrafficClass, len: number, w: number): THREE.ExtrudeGeometry {
  const halfL = len / 2;
  const s = new THREE.Shape();
  if (cls === 'suv') {
    s.moveTo(-halfL + 0.12, 0.34);
    s.lineTo(halfL - 0.1, 0.34);
    s.lineTo(halfL, 0.56);
    s.lineTo(halfL - 0.04, 1.05);
    s.lineTo(-halfL + 0.25, 1.02);
    s.lineTo(-halfL, 0.58);
    s.closePath();
  } else if (cls === 'coupe') {
    s.moveTo(-halfL + 0.14, 0.28);
    s.lineTo(halfL - 0.12, 0.28);
    s.lineTo(halfL, 0.5);
    s.lineTo(halfL - 0.18, 0.86);
    s.lineTo(0.85, 0.9);
    s.lineTo(-halfL + 0.95, 0.72);
    s.lineTo(-halfL + 0.14, 0.58);
    s.lineTo(-halfL, 0.44);
    s.closePath();
  } else if (cls === 'hatch') {
    s.moveTo(-halfL + 0.12, 0.3);
    s.lineTo(halfL - 0.1, 0.3);
    s.lineTo(halfL, 0.55);
    s.lineTo(halfL - 0.06, 0.92);
    s.lineTo(-halfL + 0.92, 0.82);
    s.lineTo(-halfL + 0.16, 0.65);
    s.lineTo(-halfL, 0.48);
    s.closePath();
  } else {
    // Sedan / Taxi
    s.moveTo(-halfL + 0.12, 0.32);
    s.lineTo(halfL - 0.1, 0.32);
    s.lineTo(halfL, 0.55);
    s.lineTo(halfL - 0.12, 0.9);
    s.lineTo(halfL - 0.82, 0.9);
    s.lineTo(-halfL + 1.0, 0.78);
    s.lineTo(-halfL + 0.14, 0.62);
    s.lineTo(-halfL, 0.48);
    s.closePath();
  }
  const exW = w - 0.16;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: exW,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  g.translate(0, 0, -exW / 2);
  g.rotateY(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

export class TrafficAndPedManager {
  private scene: THREE.Scene;
  private textures: SharedTextures;
  public cars: TrafficCar[] = [];
  public passengers: StationPassenger[] = [];
  public aiTransit: AiTransitVehicle[] = [];
  private activeTrafficCount = 18;
  private boardingCooldown = 0;
  private biome: WorldBiome = 'city';

  private sharedWheelGeo: THREE.CylinderGeometry;
  private sharedRimGeo: THREE.CylinderGeometry;
  private sharedTireMat: THREE.MeshStandardMaterial;
  private sharedRimMat: THREE.MeshStandardMaterial;
  private sharedGlassMat: THREE.MeshPhysicalMaterial;
  private sharedShadowMat: THREE.MeshBasicMaterial;
  private sharedShadowGeo: THREE.PlaneGeometry;

  constructor(scene: THREE.Scene, textures: SharedTextures, initialCarCount = 18) {
    this.scene = scene;
    this.textures = textures;
    this.activeTrafficCount = initialCarCount;

    this.sharedWheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18);
    this.sharedWheelGeo.rotateZ(Math.PI / 2);
    this.sharedRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.26, 12);
    this.sharedRimGeo.rotateZ(Math.PI / 2);

    this.sharedTireMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.9 });
    this.sharedRimMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.22, metalness: 0.92 });
    this.sharedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x162434,
      roughness: 0.06,
      metalness: 0.22,
      transparent: true,
      opacity: 0.44,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sharedShadowGeo = new THREE.PlaneGeometry(2.6, 5.2);
    this.sharedShadowGeo.rotateX(-Math.PI / 2);
    this.sharedShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    for (let i = 0; i < MAX_TRAFFIC_POOL; i++) {
      this.spawnCar(0, 0, i);
    }
    this.setTrafficDensity(initialCarCount);

    // Spawn 2 lively AI city trams (on center rails x = 0) & 2 AI buses with distinct routes!
    this.spawnAiTransit('tram', 0, -92, 0);
    this.spawnAiTransit('tram', 0, 148, 1);
    this.spawnAiTransit('bus', -(LANE_OFFSET + 1.3), 52, 0);
    this.spawnAiTransit('bus', LANE_OFFSET + 1.3, -135, 2);
  }

  public setBiome(biome: WorldBiome): void {
    this.biome = biome;
    const isCity = biome === 'city';
    for (const ai of this.aiTransit) {
      ai.mesh.visible = isCity;
    }
    for (const p of this.passengers) {
      p.mesh.visible = isCity;
    }
    const density = biome === 'field' ? 2 : biome === 'village' ? 5 : this.activeTrafficCount;
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].mesh.visible = i < density;
    }
  }

  public setTrafficDensity(count: number): void {
    this.activeTrafficCount = Math.max(0, Math.min(MAX_TRAFFIC_POOL, Math.round(count)));
    const cap = this.biome === 'field' ? Math.min(2, this.activeTrafficCount) : this.biome === 'village' ? Math.min(5, this.activeTrafficCount) : this.activeTrafficCount;
    for (let i = 0; i < this.cars.length; i++) {
      this.cars[i].mesh.visible = i < cap;
    }
  }

  private buildTrafficCarMesh(colorHex: number, cls: TrafficClass): {
    group: THREE.Group;
    brakeMat: THREE.MeshStandardMaterial;
    headMat: THREE.MeshStandardMaterial;
    wheels: THREE.Object3D[];
  } {
    const group = new THREE.Group();
    const isTaxi = cls === 'taxi';
    const paintHex = isTaxi ? 0xeab308 : colorHex;
    const paint = new THREE.MeshPhysicalMaterial({
      color: paintHex,
      metalness: isTaxi ? 0.45 : 0.85,
      roughness: 0.34,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      bumpMap: this.textures.carFlakeBump,
      bumpScale: 0.007,
    });
    const trim = new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.55, metalness: 0.3 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.16, metalness: 0.95 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xfff3d0,
      emissiveIntensity: 0.45,
      roughness: 0.15,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0x5c1111,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });

    const dims: Record<TrafficClass, { w: number; len: number; cabH: number; cabL: number; cabY: number; cabZ: number }> = {
      sedan: { w: 1.9, len: 4.55, cabH: 0.52, cabL: 2.35, cabY: 1.12, cabZ: 0.15 },
      taxi: { w: 1.9, len: 4.55, cabH: 0.52, cabL: 2.35, cabY: 1.12, cabZ: 0.15 },
      coupe: { w: 1.96, len: 4.42, cabH: 0.44, cabL: 1.95, cabY: 1.05, cabZ: 0.12 },
      suv: { w: 2.04, len: 4.78, cabH: 0.64, cabL: 3.1, cabY: 1.32, cabZ: 0.25 },
      hatch: { w: 1.84, len: 4.02, cabH: 0.54, cabL: 2.3, cabY: 1.14, cabZ: 0.35 },
    };
    const d = dims[cls];

    const shadow = new THREE.Mesh(this.sharedShadowGeo, this.sharedShadowMat);
    shadow.position.y = 0.025;
    group.add(shadow);

    // Sculpted beveled Extrude lower hull!
    const hullGeo = createAiCarExtrude(cls, d.len, d.w);
    const hull = new THREE.Mesh(hullGeo, paint);
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Visible interior cabin (dashboard, steering wheel, seats, and sculpted seated driver!)
    const intMat = new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8b090, roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: JACKET_COLORS[Math.floor(colorHex) % JACKET_COLORS.length],
      roughness: 0.8,
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x221a14, roughness: 0.88 });

    const floorDash = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.38, 0.24, 0.45), intMat);
    floorDash.position.set(0, d.cabY - d.cabH * 0.28, d.cabZ - d.cabL * 0.32);
    group.add(floorDash);
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 12), trim);
    steerWheel.position.set(-0.34, d.cabY - 0.02, d.cabZ - d.cabL * 0.16);
    steerWheel.rotation.x = -0.35;
    group.add(steerWheel);
    for (const sx of [-0.36, 0.36]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.12), intMat);
      seat.position.set(sx, d.cabY - 0.04, d.cabZ + 0.14);
      seat.rotation.x = -0.18;
      group.add(seat);
    }
    // Sculpted seated driver silhouette visible through translucent glass!
    const driverTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.24, 4, 8), shirtMat);
    driverTorso.position.set(-0.36, d.cabY - 0.02, d.cabZ - 0.02);
    driverTorso.scale.set(1.1, 1.0, 0.78);
    group.add(driverTorso);
    const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skinMat);
    driverHead.position.set(-0.36, d.cabY + 0.22, d.cabZ - 0.02);
    group.add(driverHead);
    const driverHair = new THREE.Mesh(new THREE.SphereGeometry(0.116, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    driverHair.position.set(-0.36, d.cabY + 0.24, d.cabZ - 0.02);
    group.add(driverHair);

    // Sleek A/C window pillars framing translucent smoked cabin greenhouse
    for (const sx of [-1, 1]) {
      for (const sz of [-d.cabL * 0.48, d.cabL * 0.48]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.06, d.cabH, 0.065), paint);
        pil.position.set(sx * (d.w / 2 - 0.2), d.cabY, d.cabZ + sz);
        group.add(pil);
      }
    }
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.34, d.cabH, d.cabL), this.sharedGlassMat);
    cabin.position.set(0, d.cabY, d.cabZ);
    cabin.renderOrder = 2;
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.32, 0.08, d.cabL - 0.22), paint);
    roof.position.set(0, d.cabY + d.cabH / 2 + 0.02, d.cabZ);
    group.add(roof);

    // Side mirrors
    for (const sx of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.08), paint);
      mirror.position.set(sx * (d.w / 2 + 0.02), d.cabY - 0.16, d.cabZ - d.cabL * 0.38);
      group.add(mirror);
    }

    // Coupe lip spoiler / Taxi roof light
    if (cls === 'coupe') {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.85, 0.04, 0.22), trim);
      wing.position.set(0, 0.98, d.len / 2 - 0.25);
      group.add(wing);
    } else if (isTaxi) {
      const beacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.16, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.4 })
      );
      beacon.position.set(0, d.cabY + d.cabH / 2 + 0.12, d.cabZ - 0.1);
      group.add(beacon);
    }

    // Front grille & chrome bar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.56, 0.22, 0.08), trim);
    grille.position.set(0, 0.5, -d.len / 2 + 0.02);
    group.add(grille);
    const chromeStrip = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.48, 0.04, 0.09), chrome);
    chromeStrip.position.set(0, 0.56, -d.len / 2 + 0.02);
    group.add(chromeStrip);

    // LED headlights & continuous rear taillight blade
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.07), headMat);
      hl.position.set(s * (d.w / 2 - 0.28), 0.68, -d.len / 2 - 0.01);
      group.add(hl);
    }
    const rearBar = new THREE.Mesh(new THREE.BoxGeometry(d.w * 0.82, 0.07, 0.06), brakeMat);
    rearBar.position.set(0, 0.72, d.len / 2 + 0.02);
    group.add(rearBar);

    // Wheels with bright alloy rims
    const wheels: THREE.Object3D[] = [];
    for (const [wx, wz] of [
      [-d.w / 2 + 0.06, -d.len * 0.31],
      [d.w / 2 - 0.06, -d.len * 0.31],
      [-d.w / 2 + 0.06, d.len * 0.31],
      [d.w / 2 - 0.06, d.len * 0.31],
    ]) {
      const wheelPivot = new THREE.Group();
      wheelPivot.position.set(wx, 0.34, wz);
      wheelPivot.add(new THREE.Mesh(this.sharedWheelGeo, this.sharedTireMat));
      wheelPivot.add(new THREE.Mesh(this.sharedRimGeo, this.sharedRimMat));
      group.add(wheelPivot);
      wheels.push(wheelPivot);
    }

    return { group, brakeMat, headMat, wheels };
  }

  private spawnAiTransit(kind: 'tram' | 'bus', x: number, z: number, routeIdx = 0): void {
    const g = new THREE.Group();
    const isTram = kind === 'tram';
    const w = 2.48;
    const len = isTram ? 13.6 : 10.2;
    const h = isTram ? 3.38 : 3.08;
    const routeInfo = BUS_ROUTES[routeIdx % BUS_ROUTES.length];

    const paint = new THREE.MeshPhysicalMaterial({
      color: isTram ? (routeIdx % 2 === 0 ? 0xd97706 : 0xb91c1c) : new THREE.Color(routeInfo.color),
      metalness: 0.42,
      roughness: 0.32,
      clearcoat: 1.0,
    });
    const trim = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.5 });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: 0xfff5dc,
      emissiveIntensity: 1.6,
    });
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0x6b0f0f,
      emissive: 0xff1e1e,
      emissiveIntensity: 0.5,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.4, len), paint);
    body.position.y = (h - 0.4) / 2 + 0.32;
    body.castShadow = true;
    g.add(body);

    // Smoked window band
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 1.15, len - 0.5), this.sharedGlassMat);
    winBand.position.y = 2.1;
    g.add(winBand);

    // Livery stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.05, 0.22, len - 0.3),
      new THREE.MeshStandardMaterial({ color: isTram ? 0xf8fafc : 0xf59e0b, roughness: 0.3 })
    );
    stripe.position.y = 1.25;
    g.add(stripe);

    if (isTram) {
      // Pantograph reaching overhead wire
      const panto = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 0.14), trim);
      panto.position.set(0, h + 1.0, -2.0);
      g.add(panto);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.14), trim);
      bar.position.set(0, 5.45, -2.0);
      g.add(bar);
    }

    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), headMat);
      hl.position.set(s * 0.85, 0.82, -len / 2 - 0.02);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.1), brakeMat);
      tl.position.set(s * 0.9, 1.0, len / 2 + 0.02);
      g.add(tl);
    }

    const ai: AiTransitVehicle = {
      kind,
      mesh: g,
      headMat,
      brakeMat,
      x,
      z,
      heading: isTram ? 0 : Math.PI,
      speed: 7.5,
      maxSpeed: isTram ? 10.5 : 9.2,
      stopTimer: 0,
      lastStopId: '',
    };
    ai.mesh.position.set(x, 0, z);
    ai.mesh.rotation.y = ai.heading;
    this.aiTransit.push(ai);
    this.scene.add(g);
  }

  private spawnCar(px: number, pz: number, seed: number): void {
    const classes: TrafficClass[] = ['sedan', 'coupe', 'suv', 'hatch', 'taxi'];
    const cls = classes[seed % classes.length];
    const color = TRAFFIC_COLORS[seed % TRAFFIC_COLORS.length];
    const built = this.buildTrafficCarMesh(color, cls);
    const car: TrafficCar = {
      mesh: built.group,
      brakeMat: built.brakeMat,
      headMat: built.headMat,
      wheels: built.wheels,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      heading: 0,
      speed: 10,
      targetSpeed: 11 + (seed % 5) * 1.9,
      axis: seed % 2 === 0 ? 'ns' : 'ew',
      dir: seed % 4 < 2 ? -1 : 1,
      roadCoord: 0,
      airborne: false,
      rotVelX: 0,
      rotVelZ: 0,
      braking: false,
      radius: cls === 'suv' ? 2.4 : 2.15,
    };
    this.recycleCar(car, px, pz, seed * 13.7, true);
    this.cars.push(car);
    this.scene.add(car.mesh);
  }

  private recycleCar(car: TrafficCar, px: number, pz: number, randSeed: number, initial = false): void {
    const baseGridX = Math.round(px / CHUNK_SIZE);
    const baseGridZ = Math.round(pz / CHUNK_SIZE);
    const offGrid = (Math.floor(Math.abs(Math.sin(randSeed) * 100)) % 3) - 1;
    const along = (initial ? 38 : 88) + Math.abs(Math.cos(randSeed * 1.7)) * 88;
    const alongSign = Math.sin(randSeed * 2.3) >= 0 ? 1 : -1;

    car.axis = Math.sin(randSeed * 3.1) >= 0 ? 'ns' : 'ew';
    car.dir = Math.cos(randSeed * 4.3) >= 0 ? -1 : 1;
    car.airborne = false;
    car.y = 0;
    car.vx = 0;
    car.vy = 0;
    car.vz = 0;
    car.rotVelX = 0;
    car.rotVelZ = 0;
    car.mesh.rotation.set(0, 0, 0);

    if (car.axis === 'ns') {
      car.roadCoord = (baseGridX + offGrid) * CHUNK_SIZE;
      // Keep cars cleanly in outer right/left lanes away from center steel tram rail & tram islands!
      car.x = car.roadCoord + (car.dir === -1 ? LANE_OFFSET + 1.35 : -LANE_OFFSET - 1.35);
      car.z = pz + along * alongSign;
      if (Math.hypot(car.x - px, car.z - pz) < 28) {
        car.z = pz - 62;
      }
      car.heading = car.dir === -1 ? 0 : Math.PI;
    } else {
      car.roadCoord = (baseGridZ + offGrid) * CHUNK_SIZE;
      car.z = car.roadCoord + (car.dir === 1 ? LANE_OFFSET + 1.35 : -LANE_OFFSET - 1.35);
      car.x = px + along * alongSign;
      if (Math.hypot(car.x - px, car.z - pz) < 28) {
        car.x = px + 62;
      }
      car.heading = car.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    }

    car.speed = car.targetSpeed * 0.7;
    car.mesh.position.set(car.x, car.y, car.z);
    car.mesh.rotation.y = car.heading;
  }

  private buildArticulatedPassenger(seed: number): {
    mesh: THREE.Group;
    legL: THREE.Mesh;
    legR: THREE.Mesh;
    armL: THREE.Mesh;
    armR: THREE.Mesh;
  } {
    const g = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({
      color: JACKET_COLORS[seed % JACKET_COLORS.length],
      roughness: 0.78,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: PANTS_COLORS[seed % PANTS_COLORS.length],
      roughness: 0.84,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_COLORS[seed % SKIN_COLORS.length],
      roughness: 0.68,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: HAIR_COLORS[seed % HAIR_COLORS.length],
      roughness: 0.88,
    });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.65 });

    // Sculpted Capsule torso & shoulders
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 6, 12), jacketMat);
    torso.position.y = 1.18;
    torso.scale.set(1.12, 1.0, 0.78);
    torso.castShadow = true;
    g.add(torso);

    // Optional stylish backpack or scarf
    if (seed % 3 === 0) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.8 })
      );
      pack.position.set(0, 1.2, -0.18);
      g.add(pack);
    }

    // Jacket collar / scarf + sculpted neck for realistic silhouette
    const scarfMat = new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? 0x1e293b : 0xb45309, roughness: 0.86 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.085, 10), scarfMat);
    collar.position.y = 1.44;
    g.add(collar);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.09, 10), skinMat);
    neck.position.y = 1.5;
    g.add(neck);

    // Smooth head + sculpted hair/beanie
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skinMat);
    head.position.y = 1.63;
    head.castShadow = true;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.y = 1.64;
    g.add(hair);

    // Tapered legs + shoes
    const legGeo = new THREE.CapsuleGeometry(0.068, 0.56, 4, 8);
    legGeo.translate(0, -0.34, 0);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.1, 0.86, 0);
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), shoeMat);
    shoeL.position.set(0, -0.66, 0.04);
    legL.add(shoeL);
    g.add(legL);

    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.1, 0.86, 0);
    const shoeR = shoeL.clone();
    legR.add(shoeR);
    g.add(legR);

    // Articulated arms
    const armGeo = new THREE.CapsuleGeometry(0.052, 0.42, 4, 8);
    armGeo.translate(0, -0.24, 0);
    const armL = new THREE.Mesh(armGeo, jacketMat);
    armL.position.set(-0.24, 1.38, 0);
    g.add(armL);

    const armR = new THREE.Mesh(armGeo, jacketMat);
    armR.position.set(0.24, 1.38, 0);
    g.add(armR);

    return { mesh: g, legL, legR, armL, armR };
  }

  private ensureStopPassengers(stops: TransitStop[]): void {
    const validIds = new Set(stops.map((s) => s.id));

    // Remove passengers tied to unloaded distant stops
    for (let i = this.passengers.length - 1; i >= 0; i--) {
      const p = this.passengers[i];
      if (!validIds.has(p.stopId) && p.state === 'waiting') {
        this.scene.remove(p.mesh);
        this.passengers.splice(i, 1);
      }
    }

    // Spawn 2-3 sculpted passengers strictly at each nearby transit stop platform
    for (const s of stops) {
      const existing = this.passengers.filter((p) => p.stopId === s.id).length;
      if (existing >= 2) continue;
      const toSpawn = 3 - existing;
      for (let k = 0; k < toSpawn; k++) {
        const seed = Math.abs(Math.floor(s.standX * 3 + s.standZ * 7)) + existing + k;
        const built = this.buildArticulatedPassenger(seed);
        const offsetZ = (k - 1) * 1.65;
        const homeX = s.standX + (k % 2 === 0 ? 0.35 : -0.15);
        const homeZ = s.standZ + offsetZ;
        built.mesh.position.set(homeX, 0.22, homeZ);
        built.mesh.rotation.y = -Math.PI / 2; // Facing road/rails waiting for transit
        this.scene.add(built.mesh);

        this.passengers.push({
          ...built,
          stopId: s.id,
          homeX,
          homeZ,
          x: homeX,
          z: homeZ,
          heading: -Math.PI / 2,
          state: 'waiting',
          targetX: homeX,
          targetZ: homeZ,
          walkPhase: seed * 1.3,
          idlePhase: seed * 0.9,
        });
      }
    }
  }

  public update(
    dt: number,
    worldTime: number,
    nightFactor: number,
    playerX: number,
    playerZ: number,
    playerHeading: number,
    playerSpeed: number,
    isPlayerTransit: boolean,
    doorsOpen: boolean,
    boardingEnabled: boolean,
    passengersOnboard: number,
    nearbyStops: TransitStop[],
    tornado: TornadoState
  ): {
    playerHits: Array<{ car: TrafficCar; dist: number; nx: number; nz: number }>;
    transitHits: Array<{ ai: AiTransitVehicle; dist: number; nx: number; nz: number }>;
    boardedDelta: number;
  } {
    const safeDt = Math.min(dt, 0.05);
    const playerHits: Array<{ car: TrafficCar; dist: number; nx: number; nz: number }> = [];
    const transitHits: Array<{ ai: AiTransitVehicle; dist: number; nx: number; nz: number }> = [];
    let boardedDelta = 0;

    // 1. Update active AI Traffic vehicles
    for (let i = 0; i < this.activeTrafficCount; i++) {
      const car = this.cars[i];
      if (!car.mesh.visible) continue;

      if (Math.hypot(car.x - playerX, car.z - playerZ) > 195) {
        this.recycleCar(car, playerX, playerZ, worldTime + i * 17.3);
        continue;
      }

      const tf = computeTornadoForce(tornado, car.x, car.y, car.z, 1300);
      if (tf.inInfluence && (tf.dist < tornado.radius * 2.2 || car.airborne)) {
        car.airborne = true;
        car.vx += tf.fx * safeDt;
        car.vy += (tf.fy - 14.5) * safeDt;
        car.vz += tf.fz * safeDt;
        car.x += car.vx * safeDt;
        car.y += car.vy * safeDt;
        car.z += car.vz * safeDt;
        car.rotVelX += 1.6 * safeDt;
        car.rotVelZ += 1.2 * safeDt;
        car.mesh.rotation.x += car.rotVelX * safeDt;
        car.mesh.rotation.z += car.rotVelZ * safeDt;
        if (car.y <= 0 && car.vy < 0) {
          car.y = 0;
          car.vy *= -0.35;
          car.vx *= 0.8;
          car.vz *= 0.8;
        }
        car.mesh.position.set(car.x, car.y, car.z);
        continue;
      }

      const fwdX = -Math.sin(car.heading);
      const fwdZ = -Math.cos(car.heading);
      let desiredSpeed = car.targetSpeed;
      let shouldBrake = false;

      // Intersection traffic light check
      const roadPos = car.axis === 'ns' ? car.z : car.x;
      const nextInter =
        car.dir === 1
          ? Math.ceil(roadPos / CHUNK_SIZE) * CHUNK_SIZE
          : Math.floor(roadPos / CHUNK_SIZE) * CHUNK_SIZE;
      const distToInter = Math.abs(nextInter - roadPos);
      const stopLineDist = ROAD_WIDTH / 2 + 2.8;
      if (distToInter > stopLineDist - 1.5 && distToInter < stopLineDist + 16) {
        const interX = car.axis === 'ns' ? car.roadCoord : nextInter;
        const interZ = car.axis === 'ns' ? nextInter : car.roadCoord;
        const light = getTrafficLightState(interX, interZ, worldTime);
        const myLight = car.axis === 'ns' ? light.ns : light.ew;
        if (myLight === 'red' || myLight === 'yellow') {
          desiredSpeed = 0;
          shouldBrake = true;
        }
      }

      // Check player ahead
      const toPx = playerX - car.x;
      const toPz = playerZ - car.z;
      const pFwd = toPx * fwdX + toPz * fwdZ;
      const pLat = Math.abs(toPx * fwdZ - toPz * fwdX);
      if (pFwd > 0 && pFwd < 15 && pLat < 2.8) {
        desiredSpeed = 0;
        shouldBrake = true;
      }

      // Check other cars ahead
      for (let j = 0; j < this.activeTrafficCount; j++) {
        if (i === j) continue;
        const other = this.cars[j];
        if (!other.mesh.visible || other.airborne) continue;
        const dx = other.x - car.x;
        const dz = other.z - car.z;
        const df = dx * fwdX + dz * fwdZ;
        const dl = Math.abs(dx * fwdZ - dz * fwdX);
        if (df > 0 && df < 11.5 && dl < 2.4) {
          desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speed - 2));
          shouldBrake = true;
        }
      }

      const accel = shouldBrake ? 12 : 4.2;
      if (car.speed < desiredSpeed) car.speed = Math.min(desiredSpeed, car.speed + accel * safeDt);
      else car.speed = Math.max(desiredSpeed, car.speed - accel * safeDt);

      car.braking = shouldBrake || car.speed < desiredSpeed - 1.5;
      car.vx = fwdX * car.speed;
      car.vz = fwdZ * car.speed;
      car.x += car.vx * safeDt;
      car.z += car.vz * safeDt;

      if (car.y > 0) {
        car.vy -= 18 * safeDt;
        car.y = Math.max(0, car.y + car.vy * safeDt);
      }
      car.mesh.position.set(car.x, car.y, car.z);
      car.mesh.rotation.y = car.heading;
      for (const w of car.wheels) {
        w.rotation.x -= (car.speed / 0.34) * safeDt;
      }

      car.headMat.emissiveIntensity = 0.25 + nightFactor * 2.2;
      car.brakeMat.emissiveIntensity = car.braking ? 2.6 : 0.25 + nightFactor * 0.7;

      const cdx = playerX - car.x;
      const cdz = playerZ - car.z;
      const cdist = Math.hypot(cdx, cdz);
      if (cdist < car.radius + 1.0 && car.y < 2.2) {
        const nx = cdist > 0.001 ? cdx / cdist : 1;
        const nz = cdist > 0.001 ? cdz / cdist : 0;
        playerHits.push({ car, dist: cdist, nx, nz });
      }
    }

    // 2. Update AI City Tram & AI City Bus cruising along avenue loops
    for (const ai of this.aiTransit) {
      if (ai.stopTimer > 0) {
        ai.stopTimer -= safeDt;
        ai.speed = 0;
      } else {
        ai.speed = Math.min(ai.maxSpeed, ai.speed + 4.0 * safeDt);
        const move = ai.speed * safeDt;
        ai.z += ai.kind === 'tram' ? -move : move;

        // Keep gently looped near player avenue window
        if (ai.z < playerZ - 190) ai.z = playerZ + 175;
        if (ai.z > playerZ + 190) ai.z = playerZ - 175;

        // Brief realistic pause at nearby stops
        for (const s of nearbyStops) {
          if (Math.abs(ai.z - s.z) < 2.2 && s.id !== ai.lastStopId && Math.abs(ai.x - s.x) < 12) {
            ai.stopTimer = 3.2;
            ai.lastStopId = s.id;
            break;
          }
        }
      }
      ai.mesh.position.set(ai.x, 0, ai.z);
      ai.headMat.emissiveIntensity = 0.5 + nightFactor * 2.0;
      ai.brakeMat.emissiveIntensity = ai.speed < 0.5 ? 2.4 : 0.4 + nightFactor * 0.6;

      // Tram / Bus hitbox check against player vehicle (including player tram meeting AI tram!)
      if (ai.mesh.visible) {
        const dx = playerX - ai.x;
        const dz = playerZ - ai.z;
        const dist = Math.hypot(dx, dz);
        const minClear = ai.kind === 'tram' ? 8.2 : 6.4;
        if (Math.abs(dx) < 2.6 && Math.abs(dz) < minClear) {
          transitHits.push({
            ai,
            dist,
            nx: dist > 0.001 ? dx / dist : 0,
            nz: dist > 0.001 ? dz / dist : -1,
          });
        }
      }
    }

    // 3. Station Passengers strictly at Transit Stops + Smooth Boarding / Alighting
    this.ensureStopPassengers(nearbyStops);
    this.boardingCooldown = Math.max(0, this.boardingCooldown - safeDt);

    const doorWorldX = playerX + Math.cos(playerHeading) * 1.45;
    const doorWorldZ = playerZ - Math.sin(playerHeading) * 1.45;
    const canExchange =
      boardingEnabled && isPlayerTransit && doorsOpen && Math.abs(playerSpeed) < 3.6;

    // Trigger waiting passengers to walk toward open doorway when stopped at a stop
    if (canExchange && this.boardingCooldown <= 0) {
      const candidate = this.passengers.find(
        (p) => p.state === 'waiting' && Math.hypot(p.x - playerX, p.z - playerZ) < 15
      );
      if (candidate) {
        candidate.state = 'boarding';
        candidate.targetX = doorWorldX;
        candidate.targetZ = doorWorldZ;
        this.boardingCooldown = 0.85;
      } else if (passengersOnboard > 0) {
        // Spawn a passenger stepping out back onto nearest stop curb
        const stopNear = nearbyStops.find((s) => Math.hypot(s.x - playerX, s.z - playerZ) < 15);
        if (stopNear) {
          const built = this.buildArticulatedPassenger(Math.floor(worldTime * 7));
          built.mesh.position.set(doorWorldX, 0.14, doorWorldZ);
          this.scene.add(built.mesh);
          this.passengers.push({
            ...built,
            stopId: stopNear.id,
            homeX: stopNear.standX,
            homeZ: stopNear.standZ + (Math.random() - 0.5) * 2.4,
            x: doorWorldX,
            z: doorWorldZ,
            heading: Math.atan2(stopNear.standX - doorWorldX, stopNear.standZ - doorWorldZ),
            state: 'alighting',
            targetX: stopNear.standX,
            targetZ: stopNear.standZ + (Math.random() - 0.5) * 2.4,
            walkPhase: 0,
            idlePhase: 0,
          });
          boardedDelta -= 1;
          this.boardingCooldown = 1.9;
        }
      }
    }

    // Animate all StationPassengers smoothly
    for (let i = this.passengers.length - 1; i >= 0; i--) {
      const p = this.passengers[i];
      if (p.state === 'boarding') {
        const dx = doorWorldX - p.x;
        const dz = doorWorldZ - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.75 || !doorsOpen || Math.abs(playerSpeed) > 4.5) {
          if (dist < 0.75) {
            boardedDelta += 1;
            this.scene.remove(p.mesh);
            this.passengers.splice(i, 1);
            continue;
          } else {
            p.state = 'waiting';
            p.targetX = p.homeX;
            p.targetZ = p.homeZ;
          }
        } else {
          const step = Math.min(dist, 2.35 * safeDt);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          p.heading = Math.atan2(dx, dz);
          p.walkPhase += 8.2 * safeDt;
          const sw = Math.sin(p.walkPhase) * 0.52;
          p.legL.rotation.x = sw;
          p.legR.rotation.x = -sw;
          p.armL.rotation.x = -sw * 0.7;
          p.armR.rotation.x = sw * 0.7;
        }
      } else if (p.state === 'alighting') {
        const dx = p.targetX - p.x;
        const dz = p.targetZ - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          p.state = 'waiting';
          p.heading = -Math.PI / 2;
        } else {
          const step = Math.min(dist, 2.15 * safeDt);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          p.heading = Math.atan2(dx, dz);
          p.walkPhase += 7.8 * safeDt;
          const sw = Math.sin(p.walkPhase) * 0.48;
          p.legL.rotation.x = sw;
          p.legR.rotation.x = -sw;
          p.armL.rotation.x = -sw * 0.65;
          p.armR.rotation.x = sw * 0.65;
        }
      } else {
        // Waiting calmly on platform with subtle natural breathing & idle glance
        p.idlePhase += safeDt * 1.4;
        p.legL.rotation.x *= 0.85;
        p.legR.rotation.x *= 0.85;
        p.armL.rotation.x = Math.sin(p.idlePhase) * 0.05;
        p.armR.rotation.x = -Math.sin(p.idlePhase) * 0.05;
      }

      // Subtle vertical breathing/walking bob for livelier human animation
      const bob = p.state === 'waiting' ? Math.sin(p.idlePhase * 1.1) * 0.015 : Math.abs(Math.sin(p.walkPhase)) * 0.04;
      p.mesh.position.set(p.x, (p.stopId.startsWith('tram_') ? 0.28 : 0.22) + bob, p.z);
      p.mesh.rotation.y = p.heading;
    }

    return { playerHits, transitHits, boardedDelta };
  }

  public dispose(): void {
    for (const c of this.cars) this.scene.remove(c.mesh);
    for (const p of this.passengers) this.scene.remove(p.mesh);
    for (const a of this.aiTransit) this.scene.remove(a.mesh);
    this.cars = [];
    this.passengers = [];
    this.aiTransit = [];
  }
}
