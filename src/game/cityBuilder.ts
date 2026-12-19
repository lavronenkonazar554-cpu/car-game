import * as THREE from 'three';
import {
  BLOCK_HALF,
  BUILDING_AREA_HALF,
  BuildingCollider,
  CHUNK_SIZE,
  createSeededRng,
  getTerrainHeight,
  getTrafficLightState,
  hash2D,
  ROAD_WIDTH,
  SIDEWALK_WIDTH,
} from './simulation';
import { WorldBiome } from './types';
import {
  createInteriorParallaxMaterial,
  InteriorParallaxHandle,
  SharedTextures,
} from './shaders';

export interface BreakableWindow {
  id: string;
  mesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  broken: boolean;
  normal: THREE.Vector3;
}

export interface TrafficLightNode {
  interX: number;
  interZ: number;
  nsRed: THREE.MeshStandardMaterial;
  nsYellow: THREE.MeshStandardMaterial;
  nsGreen: THREE.MeshStandardMaterial;
  ewRed: THREE.MeshStandardMaterial;
  ewYellow: THREE.MeshStandardMaterial;
  ewGreen: THREE.MeshStandardMaterial;
}

export interface TransitStop {
  id: string;
  name: string;
  kind: 'bus' | 'tram';
  x: number; // stop lane/rail world X
  z: number; // stop world Z
  standX: number; // passenger waiting platform center X
  standZ: number; // passenger waiting platform center Z
  axis: 'ns' | 'ew';
  side: 1 | -1; // +1 = east/south curb, -1 = west/north curb
}

export interface CityChunk {
  cx: number;
  cz: number;
  key: string;
  group: THREE.Group;
  colliders: BuildingCollider[];
  breakableWindows: BreakableWindow[];
  trafficLight: TrafficLightNode | null;
  stops: TransitStop[];
  railGroup: THREE.Group;
  yellowLinesGroup: THREE.Group;
}

const STOP_NAMES = [
  'Площадь Мира',
  'Проспект Авиаторов',
  'Центральный Парк',
  'Северный Вокзал',
  'Театральная',
  'Университет',
  'Набережная',
  'Бульвар Победы',
  'Садовая',
  'Музей Искусств',
  'Стадион',
  'Деловой Квартал',
];

export class InfiniteCityManager {
  private scene: THREE.Scene;
  private textures: SharedTextures;
  private wetAsphaltMat: THREE.MeshStandardMaterial;
  private parallax: InteriorParallaxHandle;
  private chunks = new Map<string, CityChunk>();
  private showYellowLines = true;
  private showTramRails = true;
  private biome: WorldBiome = 'city';
  private skyPropsGroup = new THREE.Group();
  private cloudClusters: Array<{ group: THREE.Group; baseX: number; baseZ: number; y: number; speed: number }> = [];
  private airplanes: Array<{ group: THREE.Group; dirX: number; dirZ: number; speed: number; y: number; strobe: THREE.MeshBasicMaterial }> = [];
  private villageMats: {
    grass: THREE.MeshStandardMaterial;
    fieldGrass: THREE.MeshStandardMaterial;
    dirtRoad: THREE.MeshStandardMaterial;
    woodWall: THREE.MeshStandardMaterial;
    woodDark: THREE.MeshStandardMaterial;
    roofRed: THREE.MeshStandardMaterial;
    roofSlate: THREE.MeshStandardMaterial;
    hay: THREE.MeshStandardMaterial;
    pineLeaf: THREE.MeshStandardMaterial;
    fence: THREE.MeshStandardMaterial;
    guardrail: THREE.MeshStandardMaterial;
    gantrySign: THREE.MeshStandardMaterial;
    porchGlow: THREE.MeshBasicMaterial;
  };

  private sharedMaterials: {
    sidewalk: THREE.MeshStandardMaterial;
    curb: THREE.MeshStandardMaterial;
    laneWhite: THREE.MeshBasicMaterial;
    laneYellow: THREE.MeshBasicMaterial;
    facadeBrick: THREE.MeshStandardMaterial;
    facadeConcrete: THREE.MeshStandardMaterial;
    facadeStone: THREE.MeshStandardMaterial;
    facadeDarkGlass: THREE.MeshPhysicalMaterial;
    storefrontGlass: THREE.MeshPhysicalMaterial;
    darkMetal: THREE.MeshStandardMaterial;
    railSteel: THREE.MeshStandardMaterial;
    railBed: THREE.MeshStandardMaterial;
    catenaryWire: THREE.MeshBasicMaterial;
    lampGlow: THREE.MeshBasicMaterial;
    stopGlass: THREE.MeshPhysicalMaterial;
    stopSignMat: THREE.MeshStandardMaterial;
    stopBenchMat: THREE.MeshStandardMaterial;
    tactileYellow: THREE.MeshStandardMaterial;
    treeTrunk: THREE.MeshStandardMaterial;
    foliageGreens: THREE.MeshStandardMaterial[];
  };
  private sharedGeos: {
    roadTile: THREE.PlaneGeometry;
    sidewalkSlab: THREE.BoxGeometry;
    laneDash: THREE.PlaneGeometry;
    lampPole: THREE.CylinderGeometry;
    lampArm: THREE.BoxGeometry;
    lampHead: THREE.BoxGeometry;
    treeTrunk: THREE.CylinderGeometry;
    treeCrownB: THREE.DodecahedronGeometry;
  };
  private radiusChunks: number;

  constructor(
    scene: THREE.Scene,
    textures: SharedTextures,
    wetAsphaltMat: THREE.MeshStandardMaterial,
    radiusChunks = 2
  ) {
    this.scene = scene;
    this.textures = textures;
    this.wetAsphaltMat = wetAsphaltMat;
    this.radiusChunks = radiusChunks;
    this.parallax = createInteriorParallaxMaterial();

    this.sharedMaterials = {
      sidewalk: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.sidewalkMap,
        bumpMap: textures.sidewalkBump,
        bumpScale: 0.03,
        roughness: 0.86,
        metalness: 0.04,
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0x7b8086,
        roughness: 0.88,
        metalness: 0.05,
      }),
      laneWhite: new THREE.MeshBasicMaterial({
        color: 0xe2e7ec,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      laneYellow: new THREE.MeshBasicMaterial({
        color: 0xdba43b,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      facadeBrick: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.buildingBrickMap,
        bumpMap: textures.buildingBrickBump,
        bumpScale: 0.14,
        roughness: 0.86,
        metalness: 0.04,
      }),
      facadeConcrete: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.buildingConcreteMap,
        bumpMap: textures.buildingBump,
        bumpScale: 0.04,
        roughness: 0.78,
        metalness: 0.08,
      }),
      facadeStone: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.buildingStoneMap,
        bumpMap: textures.buildingBump,
        bumpScale: 0.04,
        roughness: 0.8,
        metalness: 0.05,
      }),
      facadeDarkGlass: new THREE.MeshPhysicalMaterial({
        color: 0x1a2a3b,
        roughness: 0.14,
        metalness: 0.76,
        clearcoat: 0.95,
        clearcoatRoughness: 0.06,
      }),
      storefrontGlass: new THREE.MeshPhysicalMaterial({
        color: 0x8db2cc,
        roughness: 0.06,
        metalness: 0.12,
        transparent: true,
        opacity: 0.44,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      }),
      darkMetal: new THREE.MeshStandardMaterial({
        color: 0x20242b,
        roughness: 0.42,
        metalness: 0.8,
      }),
      railSteel: new THREE.MeshStandardMaterial({
        color: 0xbac3cd,
        roughness: 0.2,
        metalness: 0.94,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      railBed: new THREE.MeshStandardMaterial({
        color: 0x23272f,
        roughness: 0.92,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      catenaryWire: new THREE.MeshBasicMaterial({
        color: 0x181c22,
      }),
      lampGlow: new THREE.MeshBasicMaterial({
        color: 0xffe4ad,
      }),
      stopGlass: new THREE.MeshPhysicalMaterial({
        color: 0xaad0e8,
        roughness: 0.08,
        metalness: 0.15,
        transparent: true,
        opacity: 0.34,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      }),
      stopSignMat: new THREE.MeshStandardMaterial({
        color: 0x0f5ca8,
        emissive: 0x144b85,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      }),
      stopBenchMat: new THREE.MeshStandardMaterial({
        color: 0x7c5333,
        roughness: 0.78,
      }),
      tactileYellow: new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.72,
      }),
      treeTrunk: new THREE.MeshStandardMaterial({
        color: 0x4b382a,
        roughness: 0.92,
      }),
      foliageGreens: [
        new THREE.MeshStandardMaterial({ color: 0x3b5d33, roughness: 0.88 }),
        new THREE.MeshStandardMaterial({ color: 0x476b37, roughness: 0.86 }),
        new THREE.MeshStandardMaterial({ color: 0x2e4e2a, roughness: 0.9 }),
      ],
    };

    const roadGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE);
    roadGeo.rotateX(-Math.PI / 2);

    this.sharedGeos = {
      roadTile: roadGeo,
      sidewalkSlab: new THREE.BoxGeometry(BLOCK_HALF * 2, 0.22, BLOCK_HALF * 2),
      laneDash: (() => {
        const g = new THREE.PlaneGeometry(0.24, 4.2);
        g.rotateX(-Math.PI / 2);
        return g;
      })(),
      lampPole: new THREE.CylinderGeometry(0.08, 0.13, 6.2, 8),
      lampArm: new THREE.BoxGeometry(2.1, 0.1, 0.12),
      lampHead: new THREE.BoxGeometry(0.75, 0.14, 0.34),
      treeTrunk: new THREE.CylinderGeometry(0.18, 0.28, 3.2, 7),
      treeCrownB: new THREE.DodecahedronGeometry(1.4, 1),
    };

    const makeGrainTex = (baseHex: string, speckles: string[], repeatX: number, repeatY: number, planks = false) => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);
      if (planks) {
        for (let y = 0; y < 256; y += 28) {
          ctx.fillStyle = 'rgba(30,16,6,0.38)';
          ctx.fillRect(0, y, 256, 4);
          ctx.fillStyle = 'rgba(255,215,170,0.08)';
          ctx.fillRect(0, y + 4, 256, 6);
        }
      }
      let seed = planks ? 1337 : baseHex.charCodeAt(1) * 97 + baseHex.charCodeAt(2) * 31;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const count = planks ? 1800 : 4200;
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = speckles[Math.floor(rand() * speckles.length)];
        const rx = Math.floor(rand() * 256);
        const ry = Math.floor(rand() * 256);
        const rw = planks ? 6 + Math.floor(rand() * 12) : 1 + Math.floor(rand() * 3);
        const rh = planks ? 1 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 3);
        ctx.fillRect(rx, ry, rw, rh);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };

    const grassTex = makeGrainTex('#406433', ['rgba(30,55,22,0.35)', 'rgba(95,128,58,0.28)', 'rgba(48,74,34,0.32)'], 8, 8);
    const fieldTex = makeGrainTex('#8b8d3f', ['rgba(105,102,38,0.32)', 'rgba(182,162,74,0.32)', 'rgba(124,126,52,0.26)'], 10, 10);
    const dirtTex = makeGrainTex('#6e5c48', ['rgba(52,40,30,0.36)', 'rgba(146,126,98,0.28)', 'rgba(92,76,58,0.3)'], 4, 8);
    const logTex = makeGrainTex('#7a5130', ['rgba(60,36,18,0.35)', 'rgba(148,104,64,0.25)'], 2, 1, true);

    this.villageMats = {
      grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0.02 }),
      fieldGrass: new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.96, metalness: 0.02 }),
      dirtRoad: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
      woodWall: new THREE.MeshStandardMaterial({ map: logTex, roughness: 0.88 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x4b3320, roughness: 0.9 }),
      roofRed: new THREE.MeshStandardMaterial({ color: 0x7c3428, roughness: 0.8 }),
      roofSlate: new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.78 }),
      hay: new THREE.MeshStandardMaterial({ map: fieldTex, color: 0xd9bb6c, roughness: 0.96 }),
      pineLeaf: new THREE.MeshStandardMaterial({ color: 0x264427, roughness: 0.9 }),
      fence: new THREE.MeshStandardMaterial({ color: 0x6e553b, roughness: 0.9 }),
      guardrail: new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.35, metalness: 0.78 }),
      gantrySign: new THREE.MeshStandardMaterial({ color: 0x155e3c, roughness: 0.45 }),
      porchGlow: new THREE.MeshBasicMaterial({ color: 0xffd58f }),
    };

    this.scene.add(this.skyPropsGroup);
    this.buildSkyCloudsAndAirplanes();
  }

  public setBiome(biome: WorldBiome): void {
    if (this.biome === biome) return;
    this.biome = biome;
    for (const chunk of this.chunks.values()) {
      this.scene.remove(chunk.group);
    }
    this.chunks.clear();
  }

  public getBiome(): WorldBiome {
    return this.biome;
  }

  private buildSkyCloudsAndAirplanes(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.86,
      fog: true,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    // 14 billowing multi-puff cumulus cloud decks drifting high above the world
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const puffs = 4 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        const sx = 24 + ((i * 7 + p * 11) % 22);
        const sy = 8 + ((i * 3 + p * 5) % 8);
        const sz = 18 + ((i * 5 + p * 9) % 18);
        m.scale.set(sx, sy, sz);
        m.position.set((p - puffs * 0.45) * 19, (p % 2) * 4.5, ((p * 13) % 16) - 8);
        g.add(m);
      }
      const angle = (i / 14) * Math.PI * 2;
      const dist = 120 + (i % 4) * 95;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      const y = 138 + (i % 5) * 24;
      g.position.set(bx, y, bz);
      this.skyPropsGroup.add(g);
      this.cloudClusters.push({ group: g, baseX: bx, baseZ: bz, y, speed: 2.2 + (i % 4) * 0.8 });
    }

    // 2 Ambient cruising passenger airplanes with wingtip strobes & white contrails
    const planeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.45 });
    const trailMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.28, depthWrite: false });
    for (let i = 0; i < 2; i++) {
      const pg = new THREE.Group();
      const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 22, 10), planeMat);
      fuselage.rotation.x = Math.PI / 2;
      pg.add(fuselage);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(24, 0.35, 3.6), planeMat);
      wing.position.set(0, -0.2, -1);
      pg.add(wing);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 2.2), planeMat);
      tail.position.set(0, 0.5, 9.2);
      pg.add(tail);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.2, 2.8), planeMat);
      fin.position.set(0, 2.4, 9.5);
      pg.add(fin);

      const strobe = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
      const sMesh = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), strobe);
      sMesh.position.set(12, 0.1, -0.5);
      pg.add(sMesh);
      const gLight = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      gLight.position.set(-12, 0.1, -0.5);
      pg.add(gLight);

      // Dual long contrail ribbons trailing behind engines
      for (const sx of [-4.5, 4.5]) {
        const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 115), trailMat);
        trail.rotation.x = -Math.PI / 2;
        trail.position.set(sx, -0.2, 68);
        pg.add(trail);
      }

      const y = i === 0 ? 172 : 215;
      const dirX = i === 0 ? 0.85 : -0.6;
      const dirZ = i === 0 ? -0.52 : -0.8;
      pg.position.set(i === 0 ? -180 : 210, y, i === 0 ? 90 : 180);
      pg.rotation.y = Math.atan2(-dirX, -dirZ);
      this.skyPropsGroup.add(pg);
      this.airplanes.push({ group: pg, dirX, dirZ, speed: i === 0 ? 34 : 42, y, strobe });
    }
  }

  public setShowYellowLines(show: boolean): void {
    this.showYellowLines = show;
    for (const chunk of this.chunks.values()) {
      chunk.yellowLinesGroup.visible = show;
    }
  }

  public setShowTramRails(show: boolean): void {
    this.showTramRails = show;
    for (const chunk of this.chunks.values()) {
      chunk.railGroup.visible = show;
    }
  }

  public updateAround(
    playerX: number,
    playerZ: number,
    nightFactor: number,
    worldTime: number,
    wetness = 0.5,
    sunDir?: THREE.Vector3
  ): void {
    const centerCx = Math.round(playerX / CHUNK_SIZE);
    const centerCz = Math.round(playerZ / CHUNK_SIZE);

    const needed = new Set<string>();
    for (let dx = -this.radiusChunks; dx <= this.radiusChunks; dx++) {
      for (let dz = -this.radiusChunks; dz <= this.radiusChunks; dz++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = `${cx},${cz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          const chunk = this.buildChunk(cx, cz);
          this.chunks.set(key, chunk);
          this.scene.add(chunk.group);
        }
      }
    }

    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.scene.remove(chunk.group);
        this.chunks.delete(key);
      }
    }

    // Update Parallax Interior Mapping uniforms globally across all apartments!
    this.parallax.uniforms.uNight.value = nightFactor;
    this.parallax.uniforms.uTime.value = worldTime;
    this.parallax.uniforms.uWetness.value = wetness;
    if (sunDir) {
      this.parallax.uniforms.uSunDir.value.copy(sunDir);
    }

    this.sharedMaterials.lampGlow.color.setHex(nightFactor > 0.25 ? 0xffe4ad : 0xd8dee6);
    this.sharedMaterials.stopSignMat.emissiveIntensity = 0.35 + nightFactor * 1.45;

    // Update clouds and cruising airplanes relative to player position
    this.skyPropsGroup.visible = true;
    for (const c of this.cloudClusters) {
      let cx = c.baseX + ((worldTime * c.speed) % 760) - 380;
      const wrap = (v: number, center: number) => {
        const diff = v - center;
        return center + ((((diff + 380) % 760) + 760) % 760 - 380);
      };
      cx = wrap(cx, playerX);
      const cz = wrap(c.baseZ, playerZ);
      c.group.position.set(cx, c.y, cz);
    }
    for (const pl of this.airplanes) {
      pl.group.position.x += pl.dirX * pl.speed * 0.016;
      pl.group.position.z += pl.dirZ * pl.speed * 0.016;
      if (Math.hypot(pl.group.position.x - playerX, pl.group.position.z - playerZ) > 520) {
        pl.group.position.set(
          playerX - pl.dirX * 360 + (Math.random() - 0.5) * 140,
          pl.y,
          playerZ - pl.dirZ * 360 + (Math.random() - 0.5) * 140
        );
      }
      pl.strobe.color.setHex(Math.sin(worldTime * 5.2) > 0.65 ? 0xff453a : 0x450a0a);
    }

    for (const chunk of this.chunks.values()) {
      if (chunk.trafficLight) {
        const tl = chunk.trafficLight;
        const st = getTrafficLightState(tl.interX, tl.interZ, worldTime);
        tl.nsRed.emissiveIntensity = st.ns === 'red' ? 2.4 : 0.05;
        tl.nsYellow.emissiveIntensity = st.ns === 'yellow' ? 2.4 : 0.05;
        tl.nsGreen.emissiveIntensity = st.ns === 'green' ? 2.4 : 0.05;
        tl.ewRed.emissiveIntensity = st.ew === 'red' ? 2.4 : 0.05;
        tl.ewYellow.emissiveIntensity = st.ew === 'yellow' ? 2.4 : 0.05;
        tl.ewGreen.emissiveIntensity = st.ew === 'green' ? 2.4 : 0.05;
      }
    }
  }

  public getNearbyStops(x: number, z: number, range = 140): TransitStop[] {
    const out: TransitStop[] = [];
    const rSq = range * range;
    for (const chunk of this.chunks.values()) {
      for (const s of chunk.stops) {
        const dSq = (s.x - x) ** 2 + (s.z - z) ** 2;
        if (dSq <= rSq) out.push(s);
      }
    }
    return out;
  }

  public getNearbyColliders(x: number, z: number, range = 60): BuildingCollider[] {
    const out: BuildingCollider[] = [];
    const minCx = Math.floor((x - range) / CHUNK_SIZE);
    const maxCx = Math.floor((x + range) / CHUNK_SIZE);
    const minCz = Math.floor((z - range) / CHUNK_SIZE);
    const maxCz = Math.floor((z + range) / CHUNK_SIZE);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const chunk = this.chunks.get(`${cx},${cz}`);
        if (chunk) {
          for (const c of chunk.colliders) {
            out.push(c);
          }
        }
      }
    }
    return out;
  }

  public shatterWindowsNear(x: number, z: number, radius = 6.2): BreakableWindow[] {
    const hit: BreakableWindow[] = [];
    const rSq = radius * radius;
    const cx = Math.round(x / CHUNK_SIZE);
    const cz = Math.round(z / CHUNK_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const chunk = this.chunks.get(`${cx + dx},${cz + dz}`);
        if (!chunk) continue;
        for (const win of chunk.breakableWindows) {
          if (win.broken) continue;
          const dSq = (win.worldPos.x - x) ** 2 + (win.worldPos.z - z) ** 2;
          if (dSq <= rSq) {
            win.broken = true;
            win.mesh.visible = false;
            hit.push(win);
          }
        }
      }
    }
    return hit;
  }

  public getAllChunks(): IterableIterator<CityChunk> {
    return this.chunks.values();
  }

  private buildChunk(cx: number, cz: number): CityChunk {
    const key = `${cx},${cz}`;
    const group = new THREE.Group();
    const centerX = cx * CHUNK_SIZE;
    const centerZ = cz * CHUNK_SIZE;
    const blockCenterX = centerX + CHUNK_SIZE / 2;
    const blockCenterZ = centerZ + CHUNK_SIZE / 2;

    const rng = createSeededRng(Math.floor(hash2D(cx, cz, 42) * 100000000));
    const colliders: BuildingCollider[] = [];
    const breakableWindows: BreakableWindow[] = [];
    const stops: TransitStop[] = [];
    const yellowLinesGroup = new THREE.Group();
    yellowLinesGroup.visible = this.showYellowLines;
    const railGroup = new THREE.Group();
    railGroup.visible = this.showTramRails;

    if (this.biome === 'village' || this.biome === 'field') {
      this.buildNaturalChunk(group, cx, cz, centerX, centerZ, blockCenterX, blockCenterZ, rng, colliders);
      return { cx, cz, key, group, colliders, breakableWindows, trafficLight: null, stops, railGroup, yellowLinesGroup };
    }
    if (this.biome === 'highway') {
      this.buildHighwayChunk(group, yellowLinesGroup, cx, cz, centerX, centerZ, blockCenterX, blockCenterZ, rng);
      return { cx, cz, key, group, colliders, breakableWindows, trafficLight: null, stops, railGroup, yellowLinesGroup };
    }

    // 1. Wet asphalt base tile (city)
    const roadMesh = new THREE.Mesh(this.sharedGeos.roadTile, this.wetAsphaltMat);
    roadMesh.position.set(blockCenterX, 0, blockCenterZ);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // 2. Road lane markings (white crosswalks/dashes + toggleable yellow center lines)
    group.add(yellowLinesGroup);
    this.addRoadMarkings(group, yellowLinesGroup, centerX, centerZ, blockCenterX, blockCenterZ);

    // 3. Embedded Steel Tram Rails + Overhead Catenary Wire & Poles (toggleable)
    group.add(railGroup);
    this.addTramInfrastructure(railGroup, centerX, centerZ, blockCenterX, blockCenterZ);

    // 4. Raised concrete sidewalk block
    const sw = new THREE.Mesh(this.sharedGeos.sidewalkSlab, this.sharedMaterials.sidewalk);
    sw.position.set(blockCenterX, 0.11, blockCenterZ);
    sw.receiveShadow = true;
    group.add(sw);

    // 5. Transit Stops (glass shelter, bench, route sign, yellow tactile curb)
    this.addTransitStops(group, cx, cz, centerX, centerZ, blockCenterX, blockCenterZ, stops);

    // 6. Streetlamps at block corners
    const lampOffsets: Array<[number, number, number]> = [
      [-BLOCK_HALF + 1.2, -BLOCK_HALF + 1.2, Math.PI * 0.25],
      [BLOCK_HALF - 1.2, -BLOCK_HALF + 1.2, -Math.PI * 0.25],
      [-BLOCK_HALF + 1.2, BLOCK_HALF - 1.2, Math.PI * 0.75],
      [BLOCK_HALF - 1.2, BLOCK_HALF - 1.2, -Math.PI * 0.75],
    ];
    for (const [lx, lz, rotY] of lampOffsets) {
      const lamp = this.buildStreetLamp();
      lamp.position.set(blockCenterX + lx, 0.22, blockCenterZ + lz);
      lamp.rotation.y = rotY;
      group.add(lamp);
    }

    // 7. Intersection traffic lights
    const trafficLight = this.buildIntersectionLights(group, centerX, centerZ);

    // 8. Park vs urban skyline buildings (zero indoor NPCs!)
    const isPark = !(cx === 0 && cz === 0) && rng() < 0.16;
    if (isPark) {
      this.populatePark(group, blockCenterX, blockCenterZ, rng);
    } else {
      this.populateBuildings(group, cx, cz, blockCenterX, blockCenterZ, rng, colliders, breakableWindows);
    }

    // 9. Street trees along sidewalk perimeter (avoid covering transit shelters at z=center+48)
    const treePositions: Array<[number, number]> = [
      [-BLOCK_HALF + 2.2, -20],
      [-BLOCK_HALF + 2.2, 20],
      [BLOCK_HALF - 2.2, -20],
      [BLOCK_HALF - 2.2, 20],
      [-20, -BLOCK_HALF + 2.2],
      [20, -BLOCK_HALF + 2.2],
    ];
    for (const [tx, tz] of treePositions) {
      if (rng() < 0.72) {
        const tree = this.buildTree(rng);
        tree.position.set(blockCenterX + tx, 0.22, blockCenterZ + tz);
        group.add(tree);
      }
    }

    return {
      cx,
      cz,
      key,
      group,
      colliders,
      breakableWindows,
      trafficLight,
      stops,
      railGroup,
      yellowLinesGroup,
    };
  }

  private addTramInfrastructure(
    railGroup: THREE.Group,
    interX: number,
    interZ: number,
    blockCX: number,
    blockCZ: number
  ): void {
    const trackGauge = 1.52;
    const bedWidth = 2.3;
    const railLen = CHUNK_SIZE;

    // Longitudinal N-S embedded rails along x = interX
    const nsBedGeo = new THREE.PlaneGeometry(bedWidth, railLen);
    nsBedGeo.rotateX(-Math.PI / 2);
    const nsBed = new THREE.Mesh(nsBedGeo, this.sharedMaterials.railBed);
    nsBed.position.set(interX, 0.012, blockCZ);
    railGroup.add(nsBed);

    const nsRailGeo = new THREE.BoxGeometry(0.09, 0.04, railLen);
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(nsRailGeo, this.sharedMaterials.railSteel);
      r.position.set(interX + side * (trackGauge / 2), 0.025, blockCZ);
      railGroup.add(r);
    }

    // Transverse E-W embedded rails along z = interZ
    const ewBedGeo = new THREE.PlaneGeometry(railLen, bedWidth);
    ewBedGeo.rotateX(-Math.PI / 2);
    const ewBed = new THREE.Mesh(ewBedGeo, this.sharedMaterials.railBed);
    ewBed.position.set(blockCX, 0.012, interZ);
    railGroup.add(ewBed);

    const ewRailGeo = new THREE.BoxGeometry(railLen, 0.04, 0.09);
    for (const side of [-1, 1]) {
      const r = new THREE.Mesh(ewRailGeo, this.sharedMaterials.railSteel);
      r.position.set(blockCX, 0.025, interZ + side * (trackGauge / 2));
      railGroup.add(r);
    }

    // Overhead catenary contact wire at y = 6.2m (clear above chase camera, meets raised pantograph)
    const wireGeoNS = new THREE.BoxGeometry(0.022, 0.022, railLen);
    const wireNS = new THREE.Mesh(wireGeoNS, this.sharedMaterials.catenaryWire);
    wireNS.position.set(interX, 6.22, blockCZ);
    railGroup.add(wireNS);

    const wireGeoEW = new THREE.BoxGeometry(railLen, 0.022, 0.022);
    const wireEW = new THREE.Mesh(wireGeoEW, this.sharedMaterials.catenaryWire);
    wireEW.position.set(blockCX, 6.22, interZ);
    railGroup.add(wireEW);

    // Support catenary span poles midway along each block avenue
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.9, 7);
    const crossArmNS = new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 0.06, 0.06);
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(poleGeo, this.sharedMaterials.darkMetal);
      p.position.set(interX + sx * (ROAD_WIDTH / 2 + 0.9), 3.45, blockCZ);
      railGroup.add(p);
    }
    const armNS = new THREE.Mesh(crossArmNS, this.sharedMaterials.darkMetal);
    armNS.position.set(interX, 6.4, blockCZ);
    railGroup.add(armNS);

    const crossArmEW = new THREE.BoxGeometry(0.06, 0.06, ROAD_WIDTH + 2.4);
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(poleGeo, this.sharedMaterials.darkMetal);
      p.position.set(blockCX, 3.45, interZ + sz * (ROAD_WIDTH / 2 + 0.9));
      railGroup.add(p);
    }
    const armEW = new THREE.Mesh(crossArmEW, this.sharedMaterials.darkMetal);
    armEW.position.set(blockCX, 6.4, interZ);
    railGroup.add(armEW);
  }

  private addTransitStops(
    group: THREE.Group,
    cx: number,
    cz: number,
    interX: number,
    interZ: number,
    blockCX: number,
    blockCZ: number,
    stops: TransitStop[]
  ): void {
    // Place one well-detailed transit stop per avenue block along N-S road
    const nameIdx = Math.abs(cx * 7 + cz * 13) % STOP_NAMES.length;
    const stopName = STOP_NAMES[nameIdx];

    // Stop positioned on east curb of N-S avenue (interX + ROAD_WIDTH/2 + 0.8), mid-block
    const shelter = new THREE.Group();
    const curbX = interX + ROAD_WIDTH / 2;
    const stopZ = blockCZ;

    // Yellow tactile edge strip on sidewalk curb
    const tactile = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.03, 9.6),
      this.sharedMaterials.tactileYellow
    );
    tactile.position.set(-0.55, 0.23, 0);
    shelter.add(tactile);

    // Glass & steel shelter canopy
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.14, 6.2),
      this.sharedMaterials.darkMetal
    );
    roof.position.set(1.15, 2.75, 0);
    roof.castShadow = true;
    shelter.add(roof);

    const backGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(5.9, 2.35),
      this.sharedMaterials.stopGlass
    );
    backGlass.position.set(2.15, 1.48, 0);
    backGlass.rotation.y = Math.PI / 2;
    shelter.add(backGlass);

    for (const pz of [-2.85, 0, 2.85]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 2.65, 0.11),
        this.sharedMaterials.darkMetal
      );
      post.position.set(2.15, 1.42, pz);
      shelter.add(post);
    }
    const frontPostL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.65, 0.09), this.sharedMaterials.darkMetal);
    frontPostL.position.set(0.2, 1.42, -2.85);
    shelter.add(frontPostL);
    const frontPostR = frontPostL.clone();
    frontPostR.position.z = 2.85;
    shelter.add(frontPostR);

    // Wooden bench inside shelter
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.08, 3.2),
      this.sharedMaterials.stopBenchMat
    );
    bench.position.set(1.45, 0.72, 0);
    shelter.add(bench);

    // Illuminated blue Transit Stop totem pole
    const totemPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.07, 3.1, 8),
      this.sharedMaterials.darkMetal
    );
    totemPole.position.set(0.35, 1.68, -4.1);
    shelter.add(totemPole);
    const totemSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.58, 0.12),
      this.sharedMaterials.stopSignMat
    );
    totemSign.position.set(0.35, 3.2, -4.1);
    shelter.add(totemSign);

    shelter.position.set(curbX + 0.9, 0.0, stopZ);
    group.add(shelter);

    stops.push({
      id: `bus_stop_${cx}_${cz}`,
      name: stopName,
      kind: 'bus',
      x: interX + 5.4, // right lane center next to curb
      z: stopZ,
      standX: curbX + 0.45,
      standZ: stopZ,
      axis: 'ns',
      side: 1,
    });

    // Dedicated Raised Tram Island Stop right beside center steel rail!
    const tramStopZ = blockCZ + 16;
    const island = new THREE.Group();
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.28, 10.6),
      this.sharedMaterials.sidewalk
    );
    platform.position.y = 0.14;
    platform.receiveShadow = true;
    island.add(platform);

    const railEdgeYellow = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 10.4),
      this.sharedMaterials.tactileYellow
    );
    railEdgeYellow.position.set(-0.68, 0.29, 0);
    island.add(railEdgeYellow);

    // Sleek slim glass tram canopy
    const tRoof = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.1, 5.4),
      this.sharedMaterials.darkMetal
    );
    tRoof.position.set(0.08, 2.55, 0);
    tRoof.castShadow = true;
    island.add(tRoof);

    const tGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(5.1, 2.15),
      this.sharedMaterials.stopGlass
    );
    tGlass.position.set(0.68, 1.42, 0);
    tGlass.rotation.y = Math.PI / 2;
    island.add(tGlass);

    for (const pz of [-2.4, 0, 2.4]) {
      const tp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), this.sharedMaterials.darkMetal);
      tp.position.set(0.68, 1.4, pz);
      island.add(tp);
    }

    // Amber-glowing "Т" tram stop beacon sign
    const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.95, 8), this.sharedMaterials.darkMetal);
    tPole.position.set(0, 1.65, -4.4);
    island.add(tPole);
    const tSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.56, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.72, roughness: 0.3 })
    );
    tSign.position.set(0, 3.05, -4.4);
    island.add(tSign);

    island.position.set(interX + 2.15, 0, tramStopZ);
    group.add(island);

    stops.push({
      id: `tram_stop_${cx}_${cz}`,
      name: `Трамвай: ${stopName}`,
      kind: 'tram',
      x: interX, // right on steel center rail!
      z: tramStopZ,
      standX: interX + 2.05,
      standZ: tramStopZ,
      axis: 'ns',
      side: 1,
    });
  }

  private buildNaturalChunk(
    group: THREE.Group,
    cx: number,
    cz: number,
    interX: number,
    interZ: number,
    blockCX: number,
    blockCZ: number,
    rng: () => number,
    colliders: BuildingCollider[]
  ): void {
    const isVillage = this.biome === 'village';
    const segs = 14;
    const terrainGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const wx = blockCX + pos.getX(i);
      const wz = blockCZ + pos.getZ(i);
      pos.setY(i, getTerrainHeight(wx, wz, this.biome));
    }
    terrainGeo.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      isVillage ? this.villageMats.grass : this.villageMats.fieldGrass
    );
    terrainMesh.position.set(blockCX, 0, blockCZ);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // Uneven country dirt/gravel track following terrain contour along X = interX & Z = interZ
    const addRoadRibbon = (alongNS: boolean) => {
      const w = alongNS ? 9.5 : CHUNK_SIZE;
      const d = alongNS ? CHUNK_SIZE : 9.5;
      const rGeo = new THREE.PlaneGeometry(w, d, alongNS ? 4 : 16, alongNS ? 16 : 4);
      rGeo.rotateX(-Math.PI / 2);
      const rp = rGeo.attributes.position as THREE.BufferAttribute;
      const ox = alongNS ? interX : blockCX;
      const oz = alongNS ? blockCZ : interZ;
      for (let i = 0; i < rp.count; i++) {
        const wx = ox + rp.getX(i);
        const wz = oz + rp.getZ(i);
        rp.setY(i, getTerrainHeight(wx, wz, this.biome) + 0.08);
      }
      rGeo.computeVertexNormals();
      const rm = new THREE.Mesh(rGeo, this.villageMats.dirtRoad);
      rm.position.set(ox, 0, oz);
      rm.receiveShadow = true;
      group.add(rm);
    };
    addRoadRibbon(true);
    addRoadRibbon(false);

    if (isVillage) {
      // Cozy wooden log cottages with pitched roofs, warm glowing windows, fences & pine trees
      const spots: Array<[number, number]> = [
        [-20, -18], [20, -18], [-20, 20], [20, 20],
      ];
      spots.forEach(([ox, oz], idx) => {
        if (rng() < 0.2) return;
        const hx = blockCX + ox + (rng() - 0.5) * 6;
        const hz = blockCZ + oz + (rng() - 0.5) * 6;
        const hy = getTerrainHeight(hx, hz, 'village');
        const house = new THREE.Group();
        const hw = 7.5 + rng() * 3.5;
        const hd = 6.2 + rng() * 2.5;
        const hh = 3.8 + rng() * 1.4;
        const walls = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), this.villageMats.woodWall);
        walls.position.y = hh / 2;
        walls.castShadow = true;
        walls.receiveShadow = true;
        house.add(walls);

        // Pitched gable roof
        const roofGeo = new THREE.ConeGeometry(Math.max(hw, hd) * 0.78, 3.1, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, idx % 2 === 0 ? this.villageMats.roofRed : this.villageMats.roofSlate);
        roof.position.y = hh + 1.45;
        roof.castShadow = true;
        house.add(roof);

        // Framed warm cottage windows + brick chimney
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.32, 0.14), this.villageMats.woodDark);
        winFrame.position.set(0, hh * 0.56, hd / 2 + 0.03);
        house.add(winFrame);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.04), this.villageMats.porchGlow);
        win.position.set(0, hh * 0.56, hd / 2 + 0.11);
        house.add(win);
        const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.06, 0.06), this.villageMats.woodDark);
        mullionV.position.set(0, hh * 0.56, hd / 2 + 0.12);
        house.add(mullionV);
        const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.06), this.villageMats.woodDark);
        mullionH.position.set(0, hh * 0.56, hd / 2 + 0.12);
        house.add(mullionH);
        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.65, 0.75), this.villageMats.roofRed);
        chimney.position.set(hw * 0.22, hh + 2.1, -hd * 0.12);
        chimney.castShadow = true;
        house.add(chimney);

        // Wooden fence segment near road
        const fence = new THREE.Mesh(new THREE.BoxGeometry(hw + 4, 1.0, 0.22), this.villageMats.fence);
        fence.position.set(0, 0.5, hd / 2 + 3.4);
        house.add(fence);

        house.position.set(hx, hy - 0.2, hz);
        house.rotation.y = (idx % 2) * (Math.PI / 2);
        group.add(house);

        colliders.push({
          id: `v_${cx}_${cz}_${idx}`,
          minX: hx - hw / 2,
          maxX: hx + hw / 2,
          minZ: hz - hd / 2,
          maxZ: hz + hd / 2,
          height: hh + 2,
          centerX: hx,
          centerZ: hz,
          width: hw,
          depth: hd,
          hasGlass: false,
        });
      });

      // Pine trees around village yards
      for (let t = 0; t < 9; t++) {
        const tx = blockCX + (rng() - 0.5) * 68;
        const tz = blockCZ + (rng() - 0.5) * 68;
        const ty = getTerrainHeight(tx, tz, 'village');
        const pine = new THREE.Group();
        const tr = new THREE.Mesh(this.sharedGeos.treeTrunk, this.villageMats.woodDark);
        tr.position.y = 1.6;
        pine.add(tr);
        for (let tier = 0; tier < 3; tier++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - tier * 0.45, 3.2, 8), this.villageMats.pineLeaf);
          cone.position.y = 3.2 + tier * 1.9;
          cone.castShadow = true;
          pine.add(cone);
        }
        pine.position.set(tx, ty - 0.15, tz);
        group.add(pine);
      }
    } else {
      // Golden open Field biome: hay bales + lone trees + open horizons
      for (let b = 0; b < 5; b++) {
        const bx = blockCX + (rng() - 0.5) * 62;
        const bz = blockCZ + (rng() - 0.5) * 62;
        const by = getTerrainHeight(bx, bz, 'field');
        const bale = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.8, 14), this.villageMats.hay);
        bale.rotation.z = Math.PI / 2;
        bale.rotation.y = rng() * Math.PI;
        bale.position.set(bx, by + 0.9, bz);
        bale.castShadow = true;
        group.add(bale);
      }
      for (let t = 0; t < 4; t++) {
        const tx = blockCX + (rng() - 0.5) * 70;
        const tz = blockCZ + (rng() - 0.5) * 70;
        const tree = this.buildTree(rng);
        tree.position.set(tx, getTerrainHeight(tx, tz, 'field'), tz);
        group.add(tree);
      }
    }
  }

  private buildHighwayChunk(
    group: THREE.Group,
    yellowLinesGroup: THREE.Group,
    _cx: number,
    cz: number,
    interX: number,
    _interZ: number,
    blockCX: number,
    blockCZ: number,
    rng: () => number
  ): void {
    // Expansive green steppe base flanking wide expressway
    const steppe = new THREE.Mesh(this.sharedGeos.roadTile, this.villageMats.grass);
    steppe.position.set(blockCX, -0.06, blockCZ);
    steppe.receiveShadow = true;
    group.add(steppe);

    // Wide 6-lane wet asphalt highway along N-S corridor x = interX
    const hwyGeo = new THREE.PlaneGeometry(34, CHUNK_SIZE);
    hwyGeo.rotateX(-Math.PI / 2);
    const hwy = new THREE.Mesh(hwyGeo, this.wetAsphaltMat);
    hwy.position.set(interX, 0.01, blockCZ);
    hwy.receiveShadow = true;
    group.add(hwy);

    // Steel side guardrails & center median divider
    const railGeo = new THREE.BoxGeometry(0.32, 0.9, CHUNK_SIZE);
    for (const gx of [-17.4, 0, 17.4]) {
      const gr = new THREE.Mesh(railGeo, this.villageMats.guardrail);
      gr.position.set(interX + gx, 0.45, blockCZ);
      gr.castShadow = true;
      group.add(gr);
    }

    // Crisp dashed lane markings & yellow center line
    const yGeo = new THREE.PlaneGeometry(0.26, CHUNK_SIZE);
    yGeo.rotateX(-Math.PI / 2);
    for (const off of [-0.65, 0.65]) {
      const ym = new THREE.Mesh(yGeo, this.sharedMaterials.laneYellow);
      ym.position.set(interX + off, 0.03, blockCZ);
      yellowLinesGroup.add(ym);
    }
    group.add(yellowLinesGroup);

    for (let z = -36; z <= 36; z += 14) {
      for (const sx of [-11.5, -6, 6, 11.5]) {
        const d = new THREE.Mesh(this.sharedGeos.laneDash, this.sharedMaterials.laneWhite);
        d.position.set(interX + sx, 0.03, blockCZ + z);
        group.add(d);
      }
    }

    // Overhead steel highway gantry sign bridge every 2 chunks
    if (Math.abs(cz) % 2 === 0) {
      const gantry = new THREE.Group();
      for (const sx of [-18.2, 18.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.2, 0.65), this.villageMats.guardrail);
        post.position.set(sx, 4.6, 0);
        gantry.add(post);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(37.2, 0.85, 0.75), this.villageMats.guardrail);
      truss.position.set(0, 8.8, 0);
      gantry.add(truss);
      const board = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.8, 0.25), this.villageMats.gantrySign);
      board.position.set(-7.5, 8.4, 0.55);
      gantry.add(board);
      const boardR = board.clone();
      boardR.position.x = 7.5;
      gantry.add(boardR);
      gantry.position.set(interX, 0, blockCZ);
      group.add(gantry);
    }

    // Tall roadside highway lamps & sparse trees
    for (let i = 0; i < 4; i++) {
      const tx = interX + (i % 2 === 0 ? -24 - rng() * 20 : 24 + rng() * 20);
      const tz = blockCZ + (rng() - 0.5) * 76;
      const tree = this.buildTree(rng);
      tree.position.set(tx, 0, tz);
      group.add(tree);
    }
  }

  private addRoadMarkings(
    group: THREE.Group,
    yellowLinesGroup: THREE.Group,
    interX: number,
    interZ: number,
    blockCX: number,
    blockCZ: number
  ): void {
    // Double yellow center line (toggleable!)
    const nsYellowGeo = new THREE.PlaneGeometry(0.18, CHUNK_SIZE - ROAD_WIDTH - 4);
    nsYellowGeo.rotateX(-Math.PI / 2);
    for (const off of [-1.25, 1.25]) {
      const m = new THREE.Mesh(nsYellowGeo, this.sharedMaterials.laneYellow);
      m.position.set(interX + off, 0.018, blockCZ);
      yellowLinesGroup.add(m);
    }
    const ewYellowGeo = new THREE.PlaneGeometry(CHUNK_SIZE - ROAD_WIDTH - 4, 0.18);
    ewYellowGeo.rotateX(-Math.PI / 2);
    for (const off of [-1.25, 1.25]) {
      const m = new THREE.Mesh(ewYellowGeo, this.sharedMaterials.laneYellow);
      m.position.set(blockCX, 0.018, interZ + off);
      yellowLinesGroup.add(m);
    }

    // Crisp white edge shoulder lines
    const nsEdgeGeo = new THREE.PlaneGeometry(0.16, CHUNK_SIZE - ROAD_WIDTH - 2);
    nsEdgeGeo.rotateX(-Math.PI / 2);
    for (const s of [-ROAD_WIDTH / 2 + 0.45, ROAD_WIDTH / 2 - 0.45]) {
      const e = new THREE.Mesh(nsEdgeGeo, this.sharedMaterials.laneWhite);
      e.position.set(interX + s, 0.019, blockCZ);
      group.add(e);
    }
    const ewEdgeGeo = new THREE.PlaneGeometry(CHUNK_SIZE - ROAD_WIDTH - 2, 0.16);
    ewEdgeGeo.rotateX(-Math.PI / 2);
    for (const s of [-ROAD_WIDTH / 2 + 0.45, ROAD_WIDTH / 2 - 0.45]) {
      const e = new THREE.Mesh(ewEdgeGeo, this.sharedMaterials.laneWhite);
      e.position.set(blockCX, 0.019, interZ + s);
      group.add(e);
    }

    // Crosswalk stripes at intersection
    const stripeGeo = new THREE.PlaneGeometry(0.68, 3.4);
    stripeGeo.rotateX(-Math.PI / 2);
    for (let i = -3; i <= 3; i++) {
      for (const s of [-1, 1]) {
        const st = new THREE.Mesh(stripeGeo, this.sharedMaterials.laneWhite);
        st.position.set(interX + i * 2.0, 0.02, interZ + s * (ROAD_WIDTH / 2 + 1.8));
        group.add(st);
      }
      for (const s of [-1, 1]) {
        const st = new THREE.Mesh(stripeGeo, this.sharedMaterials.laneWhite);
        st.rotation.y = Math.PI / 2;
        st.position.set(interX + s * (ROAD_WIDTH / 2 + 1.8), 0.02, interZ + i * 2.0);
        group.add(st);
      }
    }

    // Dashed lane dividers
    for (let z = -30; z <= 30; z += 12) {
      for (const s of [-5.2, 5.2]) {
        const d = new THREE.Mesh(this.sharedGeos.laneDash, this.sharedMaterials.laneWhite);
        d.position.set(interX + s, 0.02, blockCZ + z);
        group.add(d);
      }
    }
    for (let x = -30; x <= 30; x += 12) {
      for (const s of [-5.2, 5.2]) {
        const d = new THREE.Mesh(this.sharedGeos.laneDash, this.sharedMaterials.laneWhite);
        d.rotation.y = Math.PI / 2;
        d.position.set(blockCX + x, 0.02, interZ + s);
        group.add(d);
      }
    }
  }

  private buildStreetLamp(): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(this.sharedGeos.lampPole, this.sharedMaterials.darkMetal);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(this.sharedGeos.lampArm, this.sharedMaterials.darkMetal);
    arm.position.set(-0.9, 6.15, 0);
    g.add(arm);

    const head = new THREE.Mesh(this.sharedGeos.lampHead, this.sharedMaterials.lampGlow);
    head.position.set(-1.75, 6.08, 0);
    g.add(head);

    return g;
  }

  private buildIntersectionLights(
    group: THREE.Group,
    interX: number,
    interZ: number
  ): TrafficLightNode {
    const mkLensMat = (color: number) =>
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.1,
        roughness: 0.2,
      });

    const node: TrafficLightNode = {
      interX,
      interZ,
      nsRed: mkLensMat(0xff2a2a),
      nsYellow: mkLensMat(0xffbb11),
      nsGreen: mkLensMat(0x22ee55),
      ewRed: mkLensMat(0xff2a2a),
      ewYellow: mkLensMat(0xffbb11),
      ewGreen: mkLensMat(0x22ee55),
    };

    const corners: Array<[number, number, boolean]> = [
      [interX + ROAD_WIDTH / 2 + 1.0, interZ + ROAD_WIDTH / 2 + 1.0, true],
      [interX - ROAD_WIDTH / 2 - 1.0, interZ - ROAD_WIDTH / 2 - 1.0, true],
      [interX + ROAD_WIDTH / 2 + 1.0, interZ - ROAD_WIDTH / 2 - 1.0, false],
      [interX - ROAD_WIDTH / 2 - 1.0, interZ + ROAD_WIDTH / 2 + 1.0, false],
    ];

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8);
    const boxGeo = new THREE.BoxGeometry(0.46, 1.32, 0.36);
    const lensGeo = new THREE.CircleGeometry(0.13, 12);

    for (const [px, pz, isNS] of corners) {
      const post = new THREE.Group();
      const pole = new THREE.Mesh(poleGeo, this.sharedMaterials.darkMetal);
      pole.position.y = 2.6;
      post.add(pole);

      const box = new THREE.Mesh(boxGeo, this.sharedMaterials.darkMetal);
      box.position.y = 5.1;
      post.add(box);

      const rMat = isNS ? node.nsRed : node.ewRed;
      const yMat = isNS ? node.nsYellow : node.ewYellow;
      const gMat = isNS ? node.nsGreen : node.ewGreen;

      for (const side of [-1, 1]) {
        const lr = new THREE.Mesh(lensGeo, rMat);
        lr.position.set(0, 5.48, side * 0.185);
        if (side < 0) lr.rotation.y = Math.PI;
        post.add(lr);

        const ly = new THREE.Mesh(lensGeo, yMat);
        ly.position.set(0, 5.1, side * 0.185);
        if (side < 0) ly.rotation.y = Math.PI;
        post.add(ly);

        const lg = new THREE.Mesh(lensGeo, gMat);
        lg.position.set(0, 4.72, side * 0.185);
        if (side < 0) lg.rotation.y = Math.PI;
        post.add(lg);
      }

      if (!isNS) post.rotation.y = Math.PI / 2;
      post.position.set(px, 0.22, pz);
      group.add(post);
    }

    return node;
  }

  private buildTree(rng: () => number): THREE.Group {
    const g = new THREE.Group();
    const scale = 0.9 + rng() * 0.38;

    const grate = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.05, 1.45),
      this.sharedMaterials.darkMetal
    );
    grate.position.y = 0.025;
    g.add(grate);

    const trunk = new THREE.Mesh(this.sharedGeos.treeTrunk, this.sharedMaterials.treeTrunk);
    trunk.position.y = 1.65 * scale;
    trunk.scale.set(scale * 0.9, scale * 1.1, scale * 0.9);
    trunk.castShadow = true;
    g.add(trunk);

    const leafMatA = this.sharedMaterials.foliageGreens[Math.floor(rng() * 3)];
    const leafMatB = this.sharedMaterials.foliageGreens[(Math.floor(rng() * 3) + 1) % 3];
    const clusters: Array<[number, number, number, number, number, number, THREE.MeshStandardMaterial]> = [
      [0, 3.85, 0, 1.15, 0.72, 1.05, leafMatA],
      [-0.78, 3.45, 0.42, 0.78, 0.58, 0.78, leafMatB],
      [0.82, 3.65, -0.35, 0.85, 0.62, 0.72, leafMatA],
      [0.15, 4.62, 0.25, 0.74, 0.55, 0.68, leafMatB],
      [-0.25, 4.35, -0.58, 0.65, 0.52, 0.68, leafMatA],
    ];
    for (const [cx, cy, cz, sx, sy, sz, mat] of clusters) {
      const puff = new THREE.Mesh(this.sharedGeos.treeCrownB, mat);
      puff.position.set(cx * scale, cy * scale, cz * scale);
      puff.scale.set(sx * scale, sy * scale, sz * scale);
      puff.rotation.set(rng() * 1.5, rng() * 3.1, rng() * 1.5);
      puff.castShadow = true;
      g.add(puff);
    }

    return g;
  }

  private populatePark(
    group: THREE.Group,
    blockCX: number,
    blockCZ: number,
    rng: () => number
  ): void {
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(BUILDING_AREA_HALF * 1.92, BUILDING_AREA_HALF * 1.92),
      new THREE.MeshStandardMaterial({ color: 0x3b5932, roughness: 0.94 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(blockCX, 0.24, blockCZ);
    lawn.receiveShadow = true;
    group.add(lawn);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.8, 0.8, 20),
      this.sharedMaterials.curb
    );
    rim.position.set(blockCX, 0.62, blockCZ);
    group.add(rim);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(4.8, 20),
      new THREE.MeshPhysicalMaterial({ color: 0x26658c, roughness: 0.08, metalness: 0.25, clearcoat: 1 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(blockCX, 0.98, blockCZ);
    group.add(water);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rng() * 0.3;
      const dist = 14 + rng() * 14;
      const tree = this.buildTree(rng);
      tree.position.set(blockCX + Math.cos(a) * dist, 0.24, blockCZ + Math.sin(a) * dist);
      group.add(tree);
    }
  }

  private populateBuildings(
    group: THREE.Group,
    cx: number,
    cz: number,
    blockCX: number,
    blockCZ: number,
    rng: () => number,
    colliders: BuildingCollider[],
    breakableWindows: BreakableWindow[]
  ): void {
    const plots: Array<[number, number, number, number]> = [
      [-16.2, -16.2, 26, 26],
      [16.2, -16.2, 26, 26],
      [-16.2, 16.2, 26, 26],
      [16.2, 16.2, 26, 26],
    ];

    const facades = [
      this.sharedMaterials.facadeBrick,
      this.sharedMaterials.facadeConcrete,
      this.sharedMaterials.facadeStone,
      this.sharedMaterials.facadeDarkGlass,
    ];

    plots.forEach(([ox, oz, maxW, maxD], idx) => {
      const w = maxW * (0.74 + rng() * 0.22);
      const d = maxD * (0.74 + rng() * 0.22);
      const bx = blockCX + ox;
      const bz = blockCZ + oz;
      const distFromOrigin = Math.hypot(cx, cz);
      const isTower = rng() < (distFromOrigin < 2 ? 0.55 : 0.32);
      const height = isTower ? 32 + rng() * 58 : 13 + rng() * 20;

      const facadeMat = isTower && rng() < 0.55
        ? this.sharedMaterials.facadeDarkGlass
        : facades[Math.floor(rng() * 3)];

      const bGroup = new THREE.Group();
      bGroup.position.set(bx, 0.22, bz);

      // 1. Primary architectural building shell
      const coreMesh = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), facadeMat);
      coreMesh.position.y = height / 2;
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      bGroup.add(coreMesh);

      // 2. Ray-Box Interior Parallax Mapping 3D Apartment Facades (ZERO NPCs!)
      const winPlaneW = w * 0.88;
      const winPlaneD = d * 0.88;
      const winH = Math.max(4, height - 5.2);
      const winGeoX = new THREE.PlaneGeometry(winPlaneW, winH);
      const winGeoZ = new THREE.PlaneGeometry(winPlaneD, winH);

      const addFacadeWindows = (pos: [number, number, number], rotY: number, geo: THREE.PlaneGeometry) => {
        const wm = new THREE.Mesh(geo, this.parallax.material);
        wm.position.set(pos[0], pos[1], pos[2]);
        wm.rotation.y = rotY;
        bGroup.add(wm);
      };
      addFacadeWindows([0, 4.6 + winH / 2, d / 2 + 0.08], 0, winGeoX);
      addFacadeWindows([0, 4.6 + winH / 2, -d / 2 - 0.08], Math.PI, winGeoX);
      addFacadeWindows([w / 2 + 0.08, 4.6 + winH / 2, 0], Math.PI / 2, winGeoZ);
      addFacadeWindows([-w / 2 - 0.08, 4.6 + winH / 2, 0], -Math.PI / 2, winGeoZ);

      // 3. Clean recessed street-level lobby (NO indoor NPC silhouettes!)
      const lobbyH = 4.2;
      const lobbyMat = new THREE.MeshStandardMaterial({
        color: 0x1e2026,
        emissive: 0x6c5132,
        emissiveIntensity: 0.28,
        roughness: 0.86,
      });
      const lobbyBox = new THREE.Mesh(new THREE.BoxGeometry(w - 1.2, lobbyH, d - 1.2), lobbyMat);
      lobbyBox.position.y = lobbyH / 2;
      bGroup.add(lobbyBox);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.7, 0.35, d + 0.7),
        this.sharedMaterials.darkMetal
      );
      awning.position.y = lobbyH + 0.15;
      bGroup.add(awning);

      // Breakable ground-floor glass windows around outer perimeter
      const winPanelW = Math.min(4.8, w * 0.42);
      const paneGeo = new THREE.PlaneGeometry(winPanelW, lobbyH - 0.5);
      const faceConfigs: Array<{ x: number; z: number; rotY: number; nx: number; nz: number }> = [
        { x: -w * 0.22, z: d / 2 + 0.06, rotY: 0, nx: 0, nz: 1 },
        { x: w * 0.22, z: d / 2 + 0.06, rotY: 0, nx: 0, nz: 1 },
        { x: -w * 0.22, z: -d / 2 - 0.06, rotY: Math.PI, nx: 0, nz: -1 },
        { x: w * 0.22, z: -d / 2 - 0.06, rotY: Math.PI, nx: 0, nz: -1 },
        { x: w / 2 + 0.06, z: 0, rotY: Math.PI / 2, nx: 1, nz: 0 },
        { x: -w / 2 - 0.06, z: 0, rotY: -Math.PI / 2, nx: -1, nz: 0 },
      ];
      faceConfigs.forEach((fc, fIdx) => {
        const glassPane = new THREE.Mesh(paneGeo, this.sharedMaterials.storefrontGlass);
        glassPane.position.set(fc.x, lobbyH / 2, fc.z);
        glassPane.rotation.y = fc.rotY;
        bGroup.add(glassPane);
        breakableWindows.push({
          id: `${cx}_${cz}_${idx}_${fIdx}`,
          mesh: glassPane,
          worldPos: new THREE.Vector3(bx + fc.x, 2.2, bz + fc.z),
          broken: false,
          normal: new THREE.Vector3(fc.nx, 0, fc.nz),
        });
      });

      // 4. Rooftop parapet & architectural crown
      const roofTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.45, 0.75, d + 0.45),
        this.sharedMaterials.darkMetal
      );
      roofTrim.position.y = height + 0.25;
      bGroup.add(roofTrim);

      if (isTower) {
        const setback = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.62, 5.5 + rng() * 6, d * 0.62),
          facadeMat
        );
        setback.position.y = height + 3.2;
        bGroup.add(setback);
        if (rng() < 0.6) {
          const spire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.12, 0.35, 14, 6),
            this.sharedMaterials.darkMetal
          );
          spire.position.y = height + 12;
          bGroup.add(spire);
        }
      } else {
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 1.4, 2.4),
          this.sharedMaterials.curb
        );
        hvac.position.set((rng() - 0.5) * w * 0.4, height + 1.0, (rng() - 0.5) * d * 0.4);
        bGroup.add(hvac);
      }

      group.add(bGroup);

      colliders.push({
        id: `b_${cx}_${cz}_${idx}`,
        minX: bx - w / 2,
        maxX: bx + w / 2,
        minZ: bz - d / 2,
        maxZ: bz + d / 2,
        height,
        centerX: bx,
        centerZ: bz,
        width: w,
        depth: d,
        hasGlass: true,
      });
    });
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.scene.remove(chunk.group);
    }
    this.chunks.clear();
    this.parallax.dispose();
  }
}

export { SIDEWALK_WIDTH };
