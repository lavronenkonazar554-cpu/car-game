import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BUS_ROUTES,
  CameraMode,
  CAR_ORDER,
  CAR_SPECS,
  CarId,
  ControlInput,
  DamageState,
  DEFAULT_UPGRADES,
  DEFAULT_WORLD_SETTINGS,
  GameMode,
  GamePhase,
  HudSnapshot,
  MinimapBlip,
  TimePreset,
  UpgradeState,
  WeatherMode,
  WorldBiome,
  WorldSettings,
} from './types';
import {
  applyImpactDamage,
  CHUNK_SIZE,
  computeTornadoForce,
  createInitialVehicleState,
  emptyDamage,
  evalQuadraticBezier,
  getTerrainHeight,
  getTerrainNormal,
  getUpgradedCarSpec,
  isNightHour,
  LANE_OFFSET,
  resolveCircleVsAABB,
  ROAD_WIDTH,
  stepVehiclePhysics,
  timePresetToHour,
  TornadoState,
  VehicleState,
} from './simulation';
import {
  createSharedTextures,
  createSkyDome,
  createTornadoMesh,
  createWetAsphaltMaterial,
  createWindshieldOverlay,
  SharedTextures,
  SkyDomeHandle,
  TornadoMeshHandle,
  WetAsphaltUniforms,
  WindshieldShaderHandle,
} from './shaders';
import { buildPlayerCar, PlayerCarRig } from './carBuilder';
import { InfiniteCityManager } from './cityBuilder';
import { TrafficAndPedManager } from './trafficAndPeds';
import { AudioVehicleKind, SoundEngine } from './audio';

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  vRotX: number;
  vRotY: number;
  life: number;
  maxLife: number;
  scale: number;
  color: number;
}

const WEATHER_ORDER: WeatherMode[] = ['clear', 'rain', 'storm', 'fog'];
const CAMERA_ORDER: CameraMode[] = ['chase', 'cockpit', 'hood'];

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _sunDir = new THREE.Vector3(0.45, 0.35, -0.82).normalize();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: SharedTextures;
  private skyDome: SkyDomeHandle;
  private wetUniforms: WetAsphaltUniforms;
  private wetAsphaltMat: THREE.MeshStandardMaterial;
  private city: InfiniteCityManager;
  private traffic: TrafficAndPedManager;
  private tornadoVisual: TornadoMeshHandle;
  private windshieldOverlay: WindshieldShaderHandle;
  private overlayScene: THREE.Scene;
  private overlayCamera: THREE.OrthographicCamera;
  private audio = new SoundEngine();

  // Lighting
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  // Player state
  private carId: CarId = 'apex_gt';
  private paintColor: string = CAR_SPECS.apex_gt.color;
  private playerRig: PlayerCarRig;
  private vehicle: VehicleState;
  private damage: DamageState = emptyDamage();
  private brokenWindows = 0;
  private distanceMeters = 0;

  // Transit state (Bus & Tram)
  private doorsOpen = false;
  private passengersOnboard = 0;
  private nearbyStopName: string | null = null;
  private railAxis: 'ns' | 'ew' = 'ns';
  private railLineCoord = 0;
  private railTurnLock = 0;
  private busRouteId = 'r04';
  private railCurve: {
    active: boolean;
    t: number;
    length: number;
    p0x: number;
    p0z: number;
    p1x: number;
    p1z: number;
    p2x: number;
    p2z: number;
    nextAxis: 'ns' | 'ew';
    nextLineCoord: number;
  } | null = null;

  // Game Mode, World Biome, Economy & Upgrades
  private gameMode: GameMode = 'sandbox';
  private biome: WorldBiome = 'city';
  private money = 2500;
  private upgrades: UpgradeState = { ...DEFAULT_UPGRADES };
  private earnedDistAccum = 0;
  private rotorAngle = 0;
  private heliVerticalVel = 0;
  private frameCounter = 0;

  // World customizable settings
  private settings: WorldSettings = { ...DEFAULT_WORLD_SETTINGS };

  // Mirrors (hardware GPU live reflections)
  private mirrorTargetRear: THREE.WebGLRenderTarget | null = null;
  private mirrorTargetSideL: THREE.WebGLRenderTarget | null = null;
  private mirrorTargetSideR: THREE.WebGLRenderTarget | null = null;
  private mirrorCamera = new THREE.PerspectiveCamera(58, 2.5, 0.25, 180);

  // Environment & Modes
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';
  private weather: WeatherMode = 'rain';
  private timePreset: TimePreset = 'sunset';
  private timeOfDay = timePresetToHour('sunset');
  private wetness = 0.55;
  private rainIntensity = 0.35;
  private headlightsOn = true;
  private wipersOn = true;
  private wiperTime = 0;
  private lightning = 0;
  private nextLightning = 5;

  // Tornado simulation
  private tornado: TornadoState = {
    active: false,
    x: 0,
    z: -120,
    vx: 3.5,
    vz: 2.0,
    radius: 15,
    strength: 38,
    age: 0,
    maxAge: 90,
    phase: 0,
  };

  // Pooled particles
  private shardPool: ParticleItem[] = [];
  private shardInstanced: THREE.InstancedMesh;
  private rainInstanced: THREE.InstancedMesh;
  private rainOffsets: Float32Array;
  private smokeTimer = 0;

  // Input state
  private keys = new Set<string>();
  private virtualWheelEnabled = false;
  private virtualSteer = 0;
  private mouseLookYaw = 0;
  private mouseLookPitch = 0;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private gamepadConnected = false;
  private gamepadName = '';
  private lastSteerInput = 0;

  // Camera smoothing & juice
  private camPos = new THREE.Vector3(6, 3.2, -16);
  private camLook = new THREE.Vector3(0, 1.2, -26);
  private trauma = 0;
  private hitstopTimer = 0;
  private worldTime = 0;
  private titleTourAngle = 0.45;
  private lastDashUpdate = 0;
  private lastHudPush = 0;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private disposed = false;
  private fpsSmooth = 60;
  private resizeObserver: ResizeObserver;
  private blipsCache: MinimapBlip[] = [];

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void, autostart = false) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'game-canvas');
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xc4a088, 0.0042);
    this.scene.fog = this.fog;

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.14, 1200);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.sunLight = new THREE.DirectionalLight(0xffcf94, 2.8);
    this.sunLight.position.set(60, 46, -75);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    this.sunLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 240;
    const sd = 58;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x7aa6d8, 0x3a322a, 0.95);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x88b4ff, 0.55);
    this.rimLight.position.set(-45, 25, 55);
    this.scene.add(this.rimLight);

    this.textures = createSharedTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome.mesh);

    this.wetUniforms = {
      uWetness: { value: this.wetness },
      uRainIntensity: { value: this.rainIntensity },
      uTime: { value: 0 },
    };
    this.wetAsphaltMat = createWetAsphaltMaterial(
      this.textures.asphaltMap,
      this.textures.asphaltBump,
      this.wetUniforms
    );

    this.city = new InfiniteCityManager(this.scene, this.textures, this.wetAsphaltMat, 2);

    // Load persisted realistic-mode economy & tuning upgrades
    try {
      const saved = localStorage.getItem('vektor_save_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { money?: number; upgrades?: Partial<UpgradeState>; gameMode?: GameMode };
        if (typeof parsed.money === 'number' && Number.isFinite(parsed.money)) this.money = parsed.money;
        if (parsed.upgrades) this.upgrades = { ...DEFAULT_UPGRADES, ...parsed.upgrades };
        if (parsed.gameMode === 'realistic' || parsed.gameMode === 'sandbox') this.gameMode = parsed.gameMode;
      }
    } catch {
      // Ignore storage access errors
    }

    this.vehicle = createInitialVehicleState(LANE_OFFSET + 1.35, -26, 0);
    this.playerRig = buildPlayerCar(CAR_SPECS[this.carId], this.textures, this.isSoftwareGl);
    this.playerRig.root.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
    this.scene.add(this.playerRig.root);

    if (!this.isSoftwareGl) {
      this.mirrorTargetRear = new THREE.WebGLRenderTarget(256, 96);
      this.mirrorTargetSideL = new THREE.WebGLRenderTarget(160, 96);
      this.mirrorTargetSideR = new THREE.WebGLRenderTarget(160, 96);
      this.attachMirrorTargets();
    }

    // Upgraded AI traffic + AI Tram + AI Bus + Stop-only StationPassengers
    this.traffic = new TrafficAndPedManager(this.scene, this.textures, this.settings.trafficDensity);

    this.tornadoVisual = createTornadoMesh();
    this.tornadoVisual.group.visible = false;
    this.scene.add(this.tornadoVisual.group);

    this.windshieldOverlay = createWindshieldOverlay();
    this.overlayScene = new THREE.Scene();
    this.overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.overlayScene.add(this.windshieldOverlay.mesh);
    this.windshieldOverlay.uniforms.uResolution.value.set(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );

    const shardCount = 260;
    const shardGeo = new THREE.BoxGeometry(0.18, 0.14, 0.05);
    const shardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.45 });
    this.shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    this.shardInstanced.frustumCulled = false;
    this.scene.add(this.shardInstanced);
    for (let i = 0; i < shardCount; i++) {
      this.shardPool.push({
        active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        rotX: 0, rotY: 0, vRotX: 0, vRotY: 0, life: 0, maxLife: 1, scale: 1, color: 0xffffff,
      });
      _mat4.makeTranslation(0, -999, 0);
      this.shardInstanced.setMatrixAt(i, _mat4);
      this.shardInstanced.setColorAt(i, _color.setHex(0xffffff));
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;

    const rainCount = 420;
    const rainGeo = new THREE.BoxGeometry(0.025, 1.35, 0.025);
    const rainMat = new THREE.MeshBasicMaterial({ color: 0xc8dcf2, transparent: true, opacity: 0.42, depthWrite: false });
    this.rainInstanced = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainInstanced.frustumCulled = false;
    this.rainOffsets = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 68;
      this.rainOffsets[i * 3 + 1] = Math.random() * 34;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    this.scene.add(this.rainInstanced);

    this.city.updateAround(this.vehicle.x, this.vehicle.z, isNightHour(this.timeOfDay), 0, this.wetness, _sunDir);
    this.applyAtmosphere(0);

    if (autostart) {
      this.startGame();
    } else {
      document.body.dataset.state = 'title';
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHudSnapshot(true);
    this.scheduleNextFrame();
  }

  private attachMirrorTargets(): void {
    if (!this.mirrorTargetRear || !this.mirrorTargetSideL || !this.mirrorTargetSideR) return;
    for (const [mat, target] of [
      [this.playerRig.cockpit.mirrorMatRear, this.mirrorTargetRear],
      [this.playerRig.cockpit.mirrorMatSideL, this.mirrorTargetSideL],
      [this.playerRig.cockpit.mirrorMatSideR, this.mirrorTargetSideR],
    ] as const) {
      mat.map = target.texture;
      mat.roughness = 0.04;
      mat.metalness = 0.1;
      mat.emissive.setHex(0xffffff);
      mat.emissiveMap = target.texture;
      mat.emissiveIntensity = 0.65;
      mat.needsUpdate = true;
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('gamepadconnected', this.handleGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnected);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const code = e.code;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (!this.keys.has(code)) {
      if (code === 'Escape' || code === 'KeyP') {
        this.togglePause();
        return;
      }
      if (this.phase === 'playing') {
        if (code === 'KeyC') this.cycleCamera();
        else if (code === 'KeyV') this.cycleCar();
        else if (code === 'KeyR') this.cycleWeather();
        else if (code === 'KeyT') this.toggleTornado();
        else if (code === 'KeyE') this.toggleHeadlights();
        else if (code === 'KeyF') this.repairCar();
        else if (code === 'KeyM') this.toggleMute();
        else if (code === 'KeyO') this.toggleDoors();
        else if ((code === 'KeyG' || code === 'KeyB') && CAR_SPECS[this.carId].isRail) {
          this.audio.playTramBell();
        }
      }
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseDragging = false;
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.mouseDragging = false;
    }
  };

  private handleGamepadConnected = (e: GamepadEvent): void => {
    this.gamepadConnected = true;
    this.gamepadName = e.gamepad.id || 'USB Руль / Геймпад';
    this.pushHudSnapshot(true);
  };

  private handleGamepadDisconnected = (): void => {
    this.gamepadConnected = false;
    this.gamepadName = '';
    this.pushHudSnapshot(true);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    this.mouseDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.mouseDragging || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.mouseLookYaw -= dx * 0.0045;
    this.mouseLookPitch = Math.max(-0.45, Math.min(0.45, this.mouseLookPitch - dy * 0.0035));
  };

  private handlePointerUp = (): void => {
    this.mouseDragging = false;
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.windshieldOverlay.uniforms.uResolution.value.set(w, h);
  }

  // ---------------------------------------------------------------------------
  // Public Control API
  // ---------------------------------------------------------------------------

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.mouseLookYaw = 0;
    this.mouseLookPitch = 0;
    this.camPos.set(this.vehicle.x, 3.0, this.vehicle.z + 9.5);
    this.camLook.set(this.vehicle.x, 1.4, this.vehicle.z - 12);
    this.pushHudSnapshot(true);
  }

  public togglePause(): void {
    if (this.phase === 'title') return;
    this.phase = this.phase === 'paused' ? 'playing' : 'paused';
    document.body.dataset.state = this.phase;
    this.keys.clear();
    this.pushHudSnapshot(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.pushHudSnapshot(true);
  }

  public restartRun(): void {
    const spec = CAR_SPECS[this.carId];
    this.vehicle = createInitialVehicleState(spec.isRail ? 0 : LANE_OFFSET + 0.85, -26, 0);
    this.railAxis = 'ns';
    this.railLineCoord = 0;
    this.damage = emptyDamage();
    this.playerRig.applyDamageVisuals(this.damage);
    this.distanceMeters = 0;
    this.doorsOpen = false;
    this.passengersOnboard = spec.isTransit ? 3 : 0;
    this.playerRig.setPassengersInside(this.passengersOnboard);
    this.tornado.active = false;
    this.tornadoVisual.group.visible = false;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.pushHudSnapshot(true);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.mouseLookYaw = 0;
    this.mouseLookPitch = 0;
    this.pushHudSnapshot(true);
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
  }

  public setCar(id: CarId): void {
    if (this.carId === id) return;
    this.carId = id;
    const spec = CAR_SPECS[id];
    this.paintColor = spec.color;
    this.doorsOpen = false;
    this.passengersOnboard = spec.isTransit ? 3 : 0;

    // Snap tram onto nearest steel rail centerline!
    if (spec.isRail) {
      this.railAxis = 'ns';
      this.railLineCoord = Math.round(this.vehicle.x / CHUNK_SIZE) * CHUNK_SIZE;
      this.vehicle.x = this.railLineCoord;
      this.vehicle.heading = 0;
      this.vehicle.vx = 0;
      this.vehicle.vz = 0;
      this.vehicle.speed = 0;
      this.audio.playTramBell();
      this.city.setShowTramRails(true);
      this.settings.showTramRails = true;
    }

    this.scene.remove(this.playerRig.root);
    this.playerRig.dispose();
    this.playerRig = buildPlayerCar(spec, this.textures, this.isSoftwareGl);
    this.railCurve = null;
    this.heliVerticalVel = 0;
    const groundY = getTerrainHeight(this.vehicle.x, this.vehicle.z, this.biome);
    if (this.vehicle.y < groundY || !spec.isAir) this.vehicle.y = groundY;
    if (spec.bodyStyle === 'bus') {
      const r = BUS_ROUTES.find((item) => item.id === this.busRouteId) ?? BUS_ROUTES[0];
      this.playerRig.setBusRoute(r.code, r.label, r.color);
      this.paintColor = r.color;
    }
    this.playerRig.root.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
    this.playerRig.root.rotation.y = this.vehicle.heading;
    this.playerRig.setPassengersInside(this.passengersOnboard);
    this.playerRig.applyDamageVisuals(this.damage);
    this.scene.add(this.playerRig.root);
    this.attachMirrorTargets();
    this.pushHudSnapshot(true);
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.persistProgress();
    this.pushHudSnapshot(true);
  }

  public setBiome(biome: WorldBiome): void {
    if (this.biome === biome) return;
    this.biome = biome;
    this.city.setBiome(biome);
    this.traffic.setBiome(biome);
    this.railCurve = null;
    const gy = getTerrainHeight(this.vehicle.x, this.vehicle.z, biome);
    this.vehicle.y = Math.max(gy, CAR_SPECS[this.carId].isAir ? gy + 8 : gy);
    if (biome === 'highway') {
      this.vehicle.x = 6;
      this.vehicle.z = -24;
      this.vehicle.heading = 0;
    }
    this.city.updateAround(this.vehicle.x, this.vehicle.z, isNightHour(this.timeOfDay), this.worldTime, this.wetness, _sunDir);
    this.pushHudSnapshot(true);
  }

  public setBusRoute(routeId: string): void {
    const r = BUS_ROUTES.find((item) => item.id === routeId) ?? BUS_ROUTES[0];
    this.busRouteId = r.id;
    if (CAR_SPECS[this.carId].bodyStyle === 'bus') {
      this.playerRig.setBusRoute(r.code, r.label, r.color);
      this.paintColor = r.color;
    }
    this.pushHudSnapshot(true);
  }

  public buyUpgrade(key: keyof UpgradeState): void {
    const lvl = this.upgrades[key];
    if (lvl >= 5) return;
    const cost = 500 + lvl * 450;
    if (this.gameMode === 'realistic') {
      if (this.money < cost) return;
      this.money -= cost;
    }
    this.upgrades = { ...this.upgrades, [key]: lvl + 1 };
    this.audio.playCashChime();
    this.persistProgress();
    this.pushHudSnapshot(true);
  }

  private persistProgress(): void {
    try {
      localStorage.setItem(
        'vektor_save_v1',
        JSON.stringify({ money: this.money, upgrades: this.upgrades, gameMode: this.gameMode })
      );
    } catch {
      // Ignore storage access errors
    }
  }

  public cycleCar(): void {
    const idx = CAR_ORDER.indexOf(this.carId);
    this.setCar(CAR_ORDER[(idx + 1) % CAR_ORDER.length]);
  }

  public setPaintColor(hex: string): void {
    this.paintColor = hex;
    this.playerRig.setPaintColor(hex);
    this.pushHudSnapshot(true);
  }

  public toggleDoors(): void {
    const spec = CAR_SPECS[this.carId];
    if (!spec.isTransit) return;
    this.doorsOpen = !this.doorsOpen;
    this.audio.playDoorChime(this.doorsOpen);
    if (!spec.isRail && this.doorsOpen) {
      this.audio.playAirBrake();
    }
    this.pushHudSnapshot(true);
  }

  public updateSettings(partial: Partial<WorldSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (partial.trafficDensity !== undefined) {
      this.traffic.setTrafficDensity(this.settings.trafficDensity);
    }
    if (partial.showYellowLines !== undefined) {
      this.city.setShowYellowLines(this.settings.showYellowLines);
    }
    if (partial.showTramRails !== undefined) {
      this.city.setShowTramRails(this.settings.showTramRails);
    }
    this.pushHudSnapshot(true);
  }

  public setWeather(weather: WeatherMode): void {
    this.weather = weather;
    this.wipersOn = weather === 'rain' || weather === 'storm';
    this.pushHudSnapshot(true);
  }

  public cycleWeather(): void {
    const idx = WEATHER_ORDER.indexOf(this.weather);
    this.setWeather(WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length]);
  }

  public setTimePreset(preset: TimePreset): void {
    this.timePreset = preset;
    this.timeOfDay = timePresetToHour(preset);
    this.settings.autoCycleTime = false;
    this.headlightsOn = preset === 'night' || preset === 'sunset';
    this.pushHudSnapshot(true);
  }

  public setTimeOfDay(hour: number): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    if (this.timeOfDay >= 5.5 && this.timeOfDay < 9) this.timePreset = 'dawn';
    else if (this.timeOfDay >= 9 && this.timeOfDay < 17) this.timePreset = 'day';
    else if (this.timeOfDay >= 17 && this.timeOfDay < 20) this.timePreset = 'sunset';
    else this.timePreset = 'night';
    this.headlightsOn = isNightHour(this.timeOfDay) > 0.35;
    this.pushHudSnapshot(true);
  }

  public toggleAutoCycleTime(): void {
    this.settings.autoCycleTime = !this.settings.autoCycleTime;
    this.pushHudSnapshot(true);
  }

  public toggleHeadlights(): void {
    this.headlightsOn = !this.headlightsOn;
    this.pushHudSnapshot(true);
  }

  public toggleWipers(): void {
    this.wipersOn = !this.wipersOn;
    this.pushHudSnapshot(true);
  }

  public toggleTornado(): void {
    if (this.tornado.active) {
      this.tornado.active = false;
      this.tornadoVisual.group.visible = false;
    } else {
      const fwdX = -Math.sin(this.vehicle.heading);
      const fwdZ = -Math.cos(this.vehicle.heading);
      this.tornado.active = true;
      this.tornado.x = this.vehicle.x + fwdX * 68;
      this.tornado.z = this.vehicle.z + fwdZ * 68;
      this.tornado.vx = (Math.random() - 0.5) * 4.5;
      this.tornado.vz = 3.2;
      this.tornado.age = 0;
      this.tornadoVisual.group.visible = true;
      this.tornadoVisual.group.position.set(this.tornado.x, 0, this.tornado.z);
      if (this.weather === 'clear') {
        this.setWeather('storm');
      }
      this.audio.playThunder();
    }
    this.pushHudSnapshot(true);
  }

  public repairCar(): void {
    this.damage = emptyDamage();
    this.playerRig.applyDamageVisuals(this.damage);
    this.windshieldOverlay.uniforms.uCrack.value = 0;
    this.pushHudSnapshot(true);
  }

  public setVirtualWheelEnabled(enabled: boolean): void {
    this.virtualWheelEnabled = enabled;
    if (!enabled) this.virtualSteer = 0;
    this.pushHudSnapshot(true);
  }

  public setVirtualSteer(angle: number): void {
    this.virtualSteer = Math.max(-1, Math.min(1, angle));
  }

  public toggleMute(): void {
    this.audio.setMuted(!this.audio.isMuted());
    this.pushHudSnapshot(true);
  }

  private spawnBurst(
    x: number, y: number, z: number, count: number, speed: number, colorHex: number, scale = 1, upBias = 4
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.shardPool.length && spawned < count; i++) {
      const p = this.shardPool[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.9) * speed;
      p.vx = Math.cos(a) * spd;
      p.vy = upBias + Math.random() * speed * 0.7;
      p.vz = Math.sin(a) * spd;
      p.rotX = Math.random() * Math.PI;
      p.rotY = Math.random() * Math.PI;
      p.vRotX = (Math.random() - 0.5) * 14;
      p.vRotY = (Math.random() - 0.5) * 14;
      p.life = 0;
      p.maxLife = 0.65 + Math.random() * 1.1;
      p.scale = scale * (0.6 + Math.random() * 0.8);
      p.color = colorHex;
      spawned++;
    }
  }

  private pollControls(): ControlInput {
    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;
    let horn = false;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('KeyG') || this.keys.has('KeyB')) horn = true;

    if (this.virtualWheelEnabled && Math.abs(this.virtualSteer) > 0.02) {
      steer = this.virtualSteer;
    }

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const activePad = pads.find((p) => p && p.connected);
    if (activePad) {
      if (!this.gamepadConnected) {
        this.gamepadConnected = true;
        this.gamepadName = activePad.id || 'USB Руль';
      }
      const axisSteer = activePad.axes[0] ?? 0;
      if (Math.abs(axisSteer) > 0.04) steer = axisSteer;
      const rTrigger = activePad.buttons[7]?.value ?? 0;
      const lTrigger = activePad.buttons[6]?.value ?? 0;
      if (rTrigger > 0.05) throttle = Math.max(throttle, rTrigger);
      if (lTrigger > 0.05) brake = Math.max(brake, lTrigger);
      if (activePad.buttons[0]?.pressed) handbrake = true;
    }

    let lift = 0;
    if (this.keys.has('Space') || this.keys.has('KeyQ')) lift += 1;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyZ')) lift -= 1;

    this.lastSteerInput = steer;
    return { throttle, brake, steer, handbrake, horn, lift };
  }

  private stepHelicopterPhysics(input: ControlInput, dt: number): void {
    const spec = CAR_SPECS.heli_x;
    const lift = input.lift ?? 0;
    const groundY = getTerrainHeight(this.vehicle.x, this.vehicle.z, this.biome);

    // Smooth yaw turn
    const targetYaw = -input.steer * 1.45;
    this.vehicle.angularVel += (targetYaw - this.vehicle.angularVel) * Math.min(1, dt * 4.5);
    this.vehicle.heading += this.vehicle.angularVel * dt;

    // Collective climb / descend + gentle hover damping
    const targetVy = lift * 16.5;
    this.heliVerticalVel += (targetVy - this.heliVerticalVel) * Math.min(1, dt * 3.8);
    this.vehicle.y += this.heliVerticalVel * dt;
    if (this.vehicle.y < groundY) {
      this.vehicle.y = groundY;
      this.heliVerticalVel = Math.max(0, this.heliVerticalVel);
      this.vehicle.onGround = true;
    } else {
      this.vehicle.onGround = false;
    }
    this.vehicle.y = Math.min(165, this.vehicle.y);

    // Forward/backward cyclic thrust
    const maxAirMs = spec.topSpeedKmh / 3.6;
    const thrust = (input.throttle - input.brake) * 24;
    this.vehicle.speed += thrust * dt;
    this.vehicle.speed *= Math.pow(0.45, dt);
    this.vehicle.speed = Math.max(-maxAirMs * 0.45, Math.min(maxAirMs, this.vehicle.speed));

    const fwdX = -Math.sin(this.vehicle.heading);
    const fwdZ = -Math.cos(this.vehicle.heading);
    this.vehicle.vx = fwdX * this.vehicle.speed;
    this.vehicle.vz = fwdZ * this.vehicle.speed;
    this.vehicle.x += this.vehicle.vx * dt;
    this.vehicle.z += this.vehicle.vz * dt;

    // Cinematic pitch & bank angles matching flight dynamics
    const targetPitch = Math.max(-0.26, Math.min(0.26, -(input.throttle - input.brake) * 0.22));
    const targetRoll = Math.max(-0.32, Math.min(0.32, -input.steer * 0.26));
    this.vehicle.pitch += (targetPitch - this.vehicle.pitch) * Math.min(1, dt * 5.2);
    this.vehicle.roll += (targetRoll - this.vehicle.roll) * Math.min(1, dt * 5.2);

    this.rotorAngle += (16 + Math.abs(lift) * 8 + (this.vehicle.y > groundY + 0.5 ? 10 : 0)) * dt;
    this.vehicle.rpm = 3200 + Math.abs(lift) * 1400 + Math.min(800, Math.abs(this.vehicle.speed) * 15);
    this.vehicle.gear = this.vehicle.y > groundY + 0.5 ? 1 : 0;
    this.vehicle.driftFactor = 0;
  }

  private stepTramRailPhysics(input: ControlInput, dt: number): void {
    const spec = CAR_SPECS.city_tram;
    const maxSpd = spec.topSpeedKmh / 3.6;
    const accel = spec.acceleration * (this.doorsOpen ? 0.1 : 1.0);
    const brakeRate = spec.brakePower;

    // Auto-close warning: tram moves slowly if doors open, full speed when closed
    let targetAccel = 0;
    if (input.throttle > 0.05) targetAccel = accel * input.throttle;
    else if (input.brake > 0.05) targetAccel = -brakeRate * input.brake;
    if (input.handbrake) {
      if (Math.abs(this.vehicle.speed) < 0.8) this.vehicle.speed = 0;
      else this.vehicle.speed -= Math.sign(this.vehicle.speed) * brakeRate * 1.4 * dt;
    } else {
      this.vehicle.speed += targetAccel * dt;
      // Gentle rolling resistance
      this.vehicle.speed *= Math.pow(0.88, dt);
    }
    this.vehicle.speed = Math.max(-maxSpd * 0.45, Math.min(maxSpd, this.vehicle.speed));

    const fwdX = -Math.sin(this.vehicle.heading);
    const fwdZ = -Math.cos(this.vehicle.heading);
    this.vehicle.vx = fwdX * this.vehicle.speed;
    this.vehicle.vz = fwdZ * this.vehicle.speed;

    // Smooth Quadratic Bezier Rail-Switch Interpolation (zero teleportation!)
    if (this.railCurve && this.railCurve.active) {
      const curveStep = (this.vehicle.speed / Math.max(1, this.railCurve.length)) * dt;
      this.railCurve.t += curveStep;
      const clampedT = Math.max(0, Math.min(1, this.railCurve.t));
      const b = evalQuadraticBezier(
        this.railCurve.p0x, this.railCurve.p0z,
        this.railCurve.p1x, this.railCurve.p1z,
        this.railCurve.p2x, this.railCurve.p2z,
        clampedT
      );
      this.vehicle.x = b.x;
      this.vehicle.z = b.z;
      if (Math.hypot(b.tx, b.tz) > 0.001) {
        this.vehicle.heading = Math.atan2(-b.tx, -b.tz);
      }
      if (this.railCurve.t >= 1) {
        this.railAxis = this.railCurve.nextAxis;
        this.railLineCoord = this.railCurve.nextLineCoord;
        this.railCurve = null;
        this.railTurnLock = 1.1;
        this.audio.playRailClack(0.9);
      }
    } else {
      this.vehicle.x += this.vehicle.vx * dt;
      this.vehicle.z += this.vehicle.vz * dt;

      // Snap smoothly onto active rail centerline
      if (this.railAxis === 'ns') {
        this.vehicle.x += (this.railLineCoord - this.vehicle.x) * Math.min(1, dt * 12);
      } else {
        this.vehicle.z += (this.railLineCoord - this.vehicle.z) * Math.min(1, dt * 12);
      }

      // Initiate smooth Bezier curve switch when steering near intersection
      this.railTurnLock = Math.max(0, this.railTurnLock - dt);
      const nearIX = Math.round(this.vehicle.x / CHUNK_SIZE) * CHUNK_SIZE;
      const nearIZ = Math.round(this.vehicle.z / CHUNK_SIZE) * CHUNK_SIZE;
      const distInter = Math.hypot(this.vehicle.x - nearIX, this.vehicle.z - nearIZ);
      if (
        this.railTurnLock <= 0 &&
        this.vehicle.speed > 1.2 &&
        distInter > 4.0 &&
        distInter < 13.5 &&
        Math.abs(input.steer) > 0.5
      ) {
        const turnRight = input.steer > 0;
        const nextAxis: 'ns' | 'ew' = this.railAxis === 'ns' ? 'ew' : 'ns';
        const exitDist = 11.5;
        const rightX = Math.cos(this.vehicle.heading);
        const rightZ = -Math.sin(this.vehicle.heading);
        const dirMul = turnRight ? 1 : -1;
        const p2x = nearIX + rightX * dirMul * exitDist;
        const p2z = nearIZ + rightZ * dirMul * exitDist;
        this.railCurve = {
          active: true,
          t: 0,
          length: Math.PI * 0.5 * exitDist * 0.92,
          p0x: this.vehicle.x,
          p0z: this.vehicle.z,
          p1x: nearIX,
          p1z: nearIZ,
          p2x,
          p2z,
          nextAxis,
          nextLineCoord: nextAxis === 'ns' ? nearIX : nearIZ,
        };
        this.audio.playRailClack(0.75);
      }
    }

    this.vehicle.y = 0;
    this.vehicle.wheelSpin += (this.vehicle.speed / spec.wheelRadius) * dt;
    this.vehicle.rpm = 600 + (Math.abs(this.vehicle.speed) / maxSpd) * (spec.maxRpm - 600);
    this.vehicle.gear = this.vehicle.speed < -0.5 ? -1 : this.vehicle.speed > 0.4 ? 1 : 0;
    this.vehicle.driftFactor = 0;
    this.vehicle.steerAngle = input.steer * 0.35;
    this.vehicle.pitch *= 0.85;
    this.vehicle.roll *= 0.85;
  }

  private applyAtmosphere(dt: number): void {
    if (this.settings.autoCycleTime && this.phase === 'playing') {
      this.timeOfDay = (this.timeOfDay + dt * 0.22 * this.settings.timeSpeed) % 24;
    }

    const nightFactor = isNightHour(this.timeOfDay);
    const weatherWet =
      this.weather === 'storm' ? 1.0 : this.weather === 'rain' ? 0.78 : this.weather === 'fog' ? 0.35 : 0.08;
    const targetWet = this.settings.wetnessOverride !== null ? this.settings.wetnessOverride : weatherWet;
    const targetRain =
      this.weather === 'storm' ? 1.0 : this.weather === 'rain' ? 0.58 : 0.0;
    const overcast =
      this.weather === 'storm' ? 0.95 : this.weather === 'rain' ? 0.65 : this.weather === 'fog' ? 0.75 : 0.12;

    const blend = Math.min(1, dt * 1.4 || 1);
    this.wetness += (targetWet - this.wetness) * blend;
    const rainBlend = targetRain === 0 ? Math.min(1, dt * 3.8 || 1) : blend;
    this.rainIntensity += (targetRain - this.rainIntensity) * rainBlend;
    if (targetRain === 0 && this.rainIntensity < 0.05) this.rainIntensity = 0;

    if (this.weather === 'storm' || this.tornado.active) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightning = 0.95;
        this.nextLightning = 4.2 + Math.random() * 7.5;
        if (this.phase === 'playing') this.audio.playThunder();
      }
    }
    this.lightning = Math.max(0, this.lightning - dt * 2.8);

    const sunAngle = ((this.timeOfDay - 6) / 13) * Math.PI;
    const sunElev = Math.sin(sunAngle) * 0.85;
    const sunAz = Math.cos(sunAngle);
    _sunDir.set(sunAz * 0.8, Math.max(-0.25, sunElev), -0.62).normalize();
    this.skyDome.uniforms.uSunDir.value.copy(_sunDir);
    this.skyDome.uniforms.uTime.value = this.worldTime;
    this.skyDome.uniforms.uNight.value = nightFactor;
    this.skyDome.uniforms.uOvercast.value = overcast;
    this.skyDome.uniforms.uLightning.value = this.lightning;

    const isSunset = nightFactor > 0.05 && nightFactor < 0.92;
    if (nightFactor >= 0.92) {
      this.skyDome.uniforms.uHorizonColor.value.setHex(0x182538);
      this.skyDome.uniforms.uZenithColor.value.setHex(0x060b16);
    } else if (isSunset) {
      this.skyDome.uniforms.uHorizonColor.value.setHex(0xd48c5a).lerp(_color.setHex(0x1e2c44), nightFactor * 0.58);
      this.skyDome.uniforms.uZenithColor.value.setHex(0x1b345c).lerp(_color.setHex(0x091120), nightFactor * 0.65);
    } else {
      this.skyDome.uniforms.uHorizonColor.value.setHex(0xc8d9ea).lerp(_color.setHex(0x4b5768), overcast * 0.72);
      this.skyDome.uniforms.uZenithColor.value.setHex(0x2862a8).lerp(_color.setHex(0x293342), overcast * 0.78);
    }

    this.fog.color.copy(this.skyDome.uniforms.uHorizonColor.value);
    const fogBase = this.weather === 'fog' ? 0.011 : this.weather === 'storm' ? 0.0062 : 0.0032;
    this.fog.density = fogBase + (this.tornado.active ? 0.002 : 0);

    this.sunLight.position.set(
      this.vehicle.x + _sunDir.x * 85,
      Math.max(18, Math.abs(_sunDir.y) * 85 + 22),
      this.vehicle.z + _sunDir.z * 85
    );
    this.sunLight.target.position.set(this.vehicle.x, 0, this.vehicle.z);

    if (nightFactor > 0.75) {
      this.sunLight.color.setHex(0x7ca2d8);
      this.sunLight.intensity = 0.65 + this.lightning * 2.2;
      this.hemiLight.color.setHex(0x385278);
      this.hemiLight.groundColor.setHex(0x1a1c22);
      this.hemiLight.intensity = 0.55 + this.lightning * 0.8;
    } else if (isSunset) {
      this.sunLight.color.setHex(0xffb478);
      this.sunLight.intensity = 1.95 * (1 - overcast * 0.4) + this.lightning * 2.0;
      this.hemiLight.color.setHex(0x6d8bb8);
      this.hemiLight.groundColor.setHex(0x3b2f26);
      this.hemiLight.intensity = 0.85;
    } else {
      this.sunLight.color.setHex(0xfff1dc);
      this.sunLight.intensity = 2.6 * (1 - overcast * 0.5) + this.lightning * 1.8;
      this.hemiLight.color.setHex(0x88b4e4);
      this.hemiLight.groundColor.setHex(0x404248);
      this.hemiLight.intensity = 1.05;
    }

    this.wetUniforms.uWetness.value = this.wetness;
    this.wetUniforms.uRainIntensity.value = this.rainIntensity;
    this.wetUniforms.uTime.value = this.worldTime;
    this.skyDome.mesh.position.copy(this.camera.position);
    this.renderer.toneMappingExposure = 1.05 + nightFactor * 0.28 + this.lightning * 0.3;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.fpsSmooth = this.fpsSmooth * 0.9 + (1 / rawDt) * 0.1;

    this.worldTime += dt;
    const nightFactor = isNightHour(this.timeOfDay);

    if (this.hitstopTimer > 0) this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    const simDt = this.phase === 'playing' && this.hitstopTimer <= 0 ? dt : 0;

    this.applyAtmosphere(this.phase === 'paused' ? 0 : dt);

    const input = this.phase === 'playing' ? this.pollControls() : { throttle: 0, brake: 0, steer: 0, handbrake: false, horn: false };
    const spec = CAR_SPECS[this.carId];

    if (simDt > 0) {
      const prevX = this.vehicle.x;
      const prevZ = this.vehicle.z;

      if (spec.isAir) {
        this.stepHelicopterPhysics(input, simDt);
      } else if (spec.isRail) {
        this.stepTramRailPhysics(input, simDt);
      } else {
        const effSpec = getUpgradedCarSpec(spec, this.upgrades);
        const groundY = getTerrainHeight(this.vehicle.x, this.vehicle.z, this.biome);
        stepVehiclePhysics(this.vehicle, input, effSpec, this.damage, this.wetness, simDt, groundY);
        // Subtle hill pitch/roll matching village/field road undulations
        if (this.biome === 'village' || this.biome === 'field') {
          const n = getTerrainNormal(this.vehicle.x, this.vehicle.z, this.biome);
          const fwdX = -Math.sin(this.vehicle.heading);
          const fwdZ = -Math.cos(this.vehicle.heading);
          const rightX = Math.cos(this.vehicle.heading);
          const rightZ = -Math.sin(this.vehicle.heading);
          const slopePitch = -(n.nx * fwdX + n.nz * fwdZ) * 0.85;
          const slopeRoll = (n.nx * rightX + n.nz * rightZ) * 0.72;
          this.vehicle.pitch += (slopePitch - this.vehicle.pitch) * Math.min(1, simDt * 6);
          this.vehicle.roll += (slopeRoll - this.vehicle.roll) * Math.min(1, simDt * 6);
        }
      }

      if (this.tornado.active) {
        this.tornado.age += simDt;
        this.tornado.phase += simDt;
        this.tornado.x += (this.tornado.vx + Math.sin(this.tornado.phase * 0.4) * 3.0) * simDt;
        this.tornado.z += (this.tornado.vz + Math.cos(this.tornado.phase * 0.35) * 3.0) * simDt;
        const tdx = this.vehicle.x - this.tornado.x;
        const tdz = this.vehicle.z - this.tornado.z;
        if (Math.hypot(tdx, tdz) > 165) {
          this.tornado.x += tdx * 0.01;
          this.tornado.z += tdz * 0.01;
        }
        this.tornadoVisual.group.position.set(this.tornado.x, 0, this.tornado.z);
        this.tornadoVisual.uniforms.uTime.value = this.worldTime;
        this.tornadoVisual.uniforms.uLightning.value = this.lightning;

        if (!spec.isRail) {
          const tf = computeTornadoForce(this.tornado, this.vehicle.x, this.vehicle.y, this.vehicle.z, spec.mass);
          if (tf.inInfluence) {
            this.vehicle.vx += tf.fx * simDt;
            this.vehicle.vy += tf.fy * simDt;
            this.vehicle.vz += tf.fz * simDt;
            if (tf.fy > 2) this.vehicle.onGround = false;
            this.trauma = Math.max(this.trauma, Math.min(0.45, (1 - tf.dist / (this.tornado.radius * 3.8)) * 0.38));
          }
        }
        if (Math.random() < 0.45) {
          const a = Math.random() * Math.PI * 2;
          const r = 4 + Math.random() * 14;
          this.spawnBurst(this.tornado.x + Math.cos(a) * r, 1.5, this.tornado.z + Math.sin(a) * r, 1, 12, 0x5c5346, 1.5, 14);
        }
      }

      if (!spec.isRail) {
        const colliders = this.city.getNearbyColliders(this.vehicle.x, this.vehicle.z, 32);
        const carRadius = spec.width * 0.62;
        for (const box of colliders) {
          const hit = resolveCircleVsAABB(
            this.vehicle.x, this.vehicle.z, carRadius, box, this.vehicle.vx, this.vehicle.vz, this.vehicle.heading
          );
          if (hit && hit.collided) {
            this.vehicle.x += hit.normalX * hit.penetration;
            this.vehicle.z += hit.normalZ * hit.penetration;
            const vn = this.vehicle.vx * hit.normalX + this.vehicle.vz * hit.normalZ;
            if (vn < 0) {
              this.vehicle.vx -= hit.normalX * vn * 1.38;
              this.vehicle.vz -= hit.normalZ * vn * 1.38;
              this.vehicle.vx *= 0.72;
              this.vehicle.vz *= 0.72;
            }
            if (hit.impactSpeed > 3.5) {
              const sev = applyImpactDamage(this.damage, hit.hitSide, hit.impactSpeed);
              this.playerRig.applyDamageVisuals(this.damage);
              this.trauma = Math.min(1, this.trauma + sev * 1.35 + 0.15);
              if (hit.impactSpeed > 14) this.hitstopTimer = 0.045;
              this.audio.playImpact(sev);

              const hx = this.vehicle.x - hit.normalX * carRadius;
              const hz = this.vehicle.z - hit.normalZ * carRadius;
              this.spawnBurst(hx, 0.85, hz, 14, 9, 0xffd166, 0.7, 3.5);

              const shattered = this.city.shatterWindowsNear(hx, hz, 6.8);
              if (shattered.length > 0) {
                this.brokenWindows += shattered.length;
                this.audio.playGlassShatter();
                for (const w of shattered) {
                  this.spawnBurst(w.worldPos.x, 1.8, w.worldPos.z, 18, 8.5, 0xa8d5f0, 1.1, 4.2);
                }
              }
            }
          }
        }
      }

      const stepDist = Math.hypot(this.vehicle.x - prevX, this.vehicle.z - prevZ);
      this.distanceMeters += stepDist;
      if (this.gameMode === 'realistic') {
        this.earnedDistAccum += stepDist;
        if (this.earnedDistAccum >= 100) {
          this.earnedDistAccum -= 100;
          this.money += 20;
        }
      }
    }

    // Update city chunks & parallax window shader uniforms
    this.city.updateAround(this.vehicle.x, this.vehicle.z, nightFactor, this.worldTime, this.wetness, _sunDir);

    // Nearby transit stops & active stop detection
    const nearbyStops = this.city.getNearbyStops(this.vehicle.x, this.vehicle.z, 125);
    const closestStop = nearbyStops.find((s) => Math.hypot(s.x - this.vehicle.x, s.z - this.vehicle.z) < 16);
    this.nearbyStopName = closestStop ? closestStop.name : null;

    // Update AI Traffic, AI Tram/Bus & Stop-only Station Passengers
    const { playerHits, transitHits, boardedDelta } = this.traffic.update(
      this.phase === 'paused' ? 0 : dt,
      this.worldTime,
      nightFactor,
      this.vehicle.x,
      this.vehicle.z,
      this.vehicle.heading,
      this.vehicle.speed,
      !!spec.isTransit,
      this.doorsOpen,
      this.settings.boardingEnabled,
      this.passengersOnboard,
      nearbyStops,
      this.tornado
    );
    if (boardedDelta !== 0) {
      this.passengersOnboard = Math.max(0, Math.min(spec.isRail ? 18 : 12, this.passengersOnboard + boardedDelta));
      this.playerRig.setPassengersInside(this.passengersOnboard);
      if (boardedDelta > 0 && this.gameMode === 'realistic') {
        this.money += boardedDelta * 150;
        this.audio.playCashChime();
        this.persistProgress();
      }
    }

    if (simDt > 0 && !spec.isAir) {
      // Traffic car collisions (now active for Trams too!)
      for (const hit of playerHits) {
        const push = (spec.isRail ? 4.2 : 3.1) - hit.dist;
        if (!spec.isRail) {
          this.vehicle.x += hit.nx * push * 0.5;
          this.vehicle.z += hit.nz * push * 0.5;
        }
        hit.car.x -= hit.nx * Math.max(0.2, push * (spec.isRail ? 1.2 : 0.5));
        hit.car.z -= hit.nz * Math.max(0.2, push * (spec.isRail ? 1.2 : 0.5));
        const relSpeed = Math.hypot(this.vehicle.vx - hit.car.vx, this.vehicle.vz - hit.car.vz);
        if (relSpeed > 3.5) {
          if (spec.isRail) {
            this.vehicle.speed *= 0.65;
            hit.car.speed *= 0.1;
          } else {
            this.vehicle.vx += hit.nx * 4.5;
            this.vehicle.vz += hit.nz * 4.5;
            hit.car.speed *= 0.25;
          }
          const sev = applyImpactDamage(this.damage, 'front', relSpeed * (spec.isRail ? 0.35 : 0.75), this.upgrades.armor);
          this.playerRig.applyDamageVisuals(this.damage);
          this.trauma = Math.min(1, this.trauma + sev * 1.1);
          this.audio.playImpact(Math.max(0.4, sev));
          this.spawnBurst((this.vehicle.x + hit.car.x) * 0.5, 0.95, (this.vehicle.z + hit.car.z) * 0.5, 14, 9, 0xf59e0b, 0.85, 3.5);
        }
      }

      // Tram / Bus hitbox collisions (meeting AI tram on rails!)
      for (const th of transitHits) {
        if (this.vehicle.y > 3.6) continue;
        const pushZ = th.nz >= 0 ? 0.35 : -0.35;
        this.vehicle.z += pushZ;
        if (!spec.isRail) this.vehicle.x += th.nx * 0.3;
        if (Math.abs(this.vehicle.speed) > 1.2) {
          this.vehicle.speed *= -0.25;
          th.ai.speed = 0;
          const sev = applyImpactDamage(this.damage, 'front', 8, this.upgrades.armor);
          this.playerRig.applyDamageVisuals(this.damage);
          this.trauma = Math.min(1, this.trauma + 0.35);
          this.audio.playImpact(0.75);
          this.spawnBurst((this.vehicle.x + th.ai.x) * 0.5, 1.4, (this.vehicle.z + th.ai.z) * 0.5, 18, 10, 0xfbbf24, 0.9, 4.2);
          void sev;
        }
      }
    }

    // Sync player 3D rig
    this.playerRig.root.position.set(this.vehicle.x, this.vehicle.y, this.vehicle.z);
    this.playerRig.root.rotation.y = this.vehicle.heading;
    this.playerRig.bodyGroup.rotation.x = this.vehicle.pitch;
    this.playerRig.bodyGroup.rotation.z = this.vehicle.roll;
    this.playerRig.setDoorsOpen(this.doorsOpen, dt);
    if (spec.isAir) {
      this.playerRig.setRotorSpin(this.rotorAngle);
    }

    const wheelSteer = spec.isRail ? 0 : -this.vehicle.steerAngle * 0.55;
    this.playerRig.wheels.fl.rotation.y = wheelSteer;
    this.playerRig.wheels.fr.rotation.y = wheelSteer;
    this.playerRig.wheels.flSpin.rotation.x = -this.vehicle.wheelSpin;
    this.playerRig.wheels.frSpin.rotation.x = -this.vehicle.wheelSpin;
    this.playerRig.wheels.rlSpin.rotation.x = -this.vehicle.wheelSpin;
    this.playerRig.wheels.rrSpin.rotation.x = -this.vehicle.wheelSpin;

    this.playerRig.cockpit.steeringWheel.rotation.z = -this.vehicle.steerAngle * 1.95;

    if (this.wipersOn && this.phase !== 'paused') {
      this.wiperTime += dt * (this.weather === 'storm' ? 4.8 : 3.2);
    }
    const wiperWave = this.wipersOn ? Math.sin(this.wiperTime) : -1;
    const wiperAngle = (wiperWave * 0.5 + 0.5) * 1.45;
    this.playerRig.cockpit.wiperL.rotation.z = -wiperAngle;
    this.playerRig.cockpit.wiperR.rotation.z = -wiperAngle;

    this.playerRig.headlightL.intensity = this.headlightsOn ? 5.5 + nightFactor * 7.5 : 0;
    this.playerRig.headlightR.intensity = this.headlightsOn ? 5.5 + nightFactor * 7.5 : 0;
    this.playerRig.headlightMat.emissiveIntensity = this.headlightsOn ? 2.4 : 0.1;
    this.playerRig.brakeLightMat.emissiveIntensity = input.brake > 0 || input.handbrake ? 3.2 : 0.45 + nightFactor * 0.7;

    if (this.damage.engine > 0.25 && this.phase === 'playing') {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.08;
        const fwdX = -Math.sin(this.vehicle.heading);
        const fwdZ = -Math.cos(this.vehicle.heading);
        this.spawnBurst(this.vehicle.x + fwdX * 1.7, spec.hoodHeight + 0.1, this.vehicle.z + fwdZ * 1.7, 1, 1.4, this.damage.engine > 0.65 ? 0x2a2c30 : 0x9aa0a8, 1.4, 2.8);
      }
    }

    if (now - this.lastDashUpdate > 85) {
      this.lastDashUpdate = now;
      const gStr = spec.isRail
        ? this.vehicle.speed < -0.5 ? 'R' : this.vehicle.speed > 0.4 ? 'D' : 'N'
        : this.vehicle.gear === -1 ? 'R' : this.vehicle.gear === 0 ? 'N' : String(this.vehicle.gear);
      this.playerRig.updateDashboard(Math.abs(this.vehicle.speed) * 3.6, this.vehicle.rpm, spec.maxRpm, gStr, this.damage.total);
    }

    this.updateParticles(this.phase === 'paused' ? 0 : dt);
    this.updateCamera(dt, spec);

    const audioKind: AudioVehicleKind = spec.isAir ? 'heli' : spec.isRail ? 'tram' : spec.bodyStyle === 'bus' ? 'bus' : 'car';
    const tornadoProx = this.tornado.active
      ? Math.max(0, 1 - Math.hypot(this.vehicle.x - this.tornado.x, this.vehicle.z - this.tornado.z) / 140)
      : 0;
    this.audio.update(
      this.vehicle.rpm,
      spec.maxRpm,
      this.vehicle.speed,
      spec.isAir ? (input.lift ?? 0) : input.throttle,
      this.vehicle.driftFactor,
      this.rainIntensity,
      tornadoProx,
      input.horn,
      this.phase !== 'playing',
      audioKind,
      dt
    );

    this.frameCounter++;
    // Throttle live cockpit mirrors to every 2nd frame for silky-smooth first-person FPS
    if (!this.isSoftwareGl && this.cameraMode === 'cockpit' && this.phase === 'playing' && !spec.isAir && this.frameCounter % 2 === 0) {
      this.renderCockpitMirrors(spec);
    }

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    const showWindshield = this.cameraMode === 'cockpit' && this.phase === 'playing' && (this.rainIntensity > 0.02 || this.damage.windshield > 0.08);
    if (showWindshield) {
      this.windshieldOverlay.uniforms.uTime.value = this.worldTime;
      this.windshieldOverlay.uniforms.uRain.value = this.rainIntensity;
      this.windshieldOverlay.uniforms.uWiperPhase.value = wiperWave;
      this.windshieldOverlay.uniforms.uWiperOn.value = this.wipersOn ? 1 : 0;
      this.windshieldOverlay.uniforms.uCrack.value = this.damage.windshield;
      this.windshieldOverlay.uniforms.uSpeed.value = Math.abs(this.vehicle.speed);
      this.windshieldOverlay.uniforms.uNight.value = nightFactor;
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, this.overlayCamera);
    }

    if (now - this.lastHudPush > 95) {
      this.lastHudPush = now;
      this.pushHudSnapshot(false);
    }

    this.scheduleNextFrame();
  }

  private renderCockpitMirrors(spec: typeof CAR_SPECS[CarId]): void {
    if (!this.mirrorTargetRear || !this.mirrorTargetSideL || !this.mirrorTargetSideR) return;
    const savedVis = this.playerRig.root.visible;
    this.playerRig.root.visible = false;

    const sinH = Math.sin(this.vehicle.heading);
    const cosH = Math.cos(this.vehicle.heading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    this.mirrorCamera.aspect = 2.66;
    this.mirrorCamera.updateProjectionMatrix();
    this.mirrorCamera.position.set(this.vehicle.x - fwdX * 1.1, this.vehicle.y + spec.height - 0.15, this.vehicle.z - fwdZ * 1.1);
    this.mirrorCamera.lookAt(this.vehicle.x - fwdX * 30, this.vehicle.y + 1.1, this.vehicle.z - fwdZ * 30);
    this.renderer.setRenderTarget(this.mirrorTargetRear);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirrorCamera);

    this.mirrorCamera.aspect = 1.66;
    this.mirrorCamera.updateProjectionMatrix();
    this.mirrorCamera.position.set(
      this.vehicle.x - rightX * (spec.width / 2 + 0.18) - fwdX * 0.4,
      this.vehicle.y + spec.hoodHeight + 0.25,
      this.vehicle.z - rightZ * (spec.width / 2 + 0.18) - fwdZ * 0.4
    );
    this.mirrorCamera.lookAt(
      this.vehicle.x - rightX * 3.5 - fwdX * 26,
      this.vehicle.y + 1.0,
      this.vehicle.z - rightZ * 3.5 - fwdZ * 26
    );
    this.renderer.setRenderTarget(this.mirrorTargetSideL);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirrorCamera);

    this.mirrorCamera.position.set(
      this.vehicle.x + rightX * (spec.width / 2 + 0.18) - fwdX * 0.4,
      this.vehicle.y + spec.hoodHeight + 0.25,
      this.vehicle.z + rightZ * (spec.width / 2 + 0.18) - fwdZ * 0.4
    );
    this.mirrorCamera.lookAt(
      this.vehicle.x + rightX * 3.5 - fwdX * 26,
      this.vehicle.y + 1.0,
      this.vehicle.z + rightZ * 3.5 - fwdZ * 26
    );
    this.renderer.setRenderTarget(this.mirrorTargetSideR);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirrorCamera);

    this.renderer.setRenderTarget(null);
    this.playerRig.root.visible = savedVis;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.shardPool.length; i++) {
      const p = this.shardPool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeTranslation(0, -999, 0);
        this.shardInstanced.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.35;
        p.vx *= 0.72;
        p.vz *= 0.72;
      }
      p.rotX += p.vRotX * dt;
      p.rotY += p.vRotY * dt;
      const fade = Math.max(0.05, 1 - p.life / p.maxLife);
      _euler.set(p.rotX, p.rotY, 0);
      _quat.setFromEuler(_euler);
      _vec3B.set(p.x, p.y, p.z);
      _scale.setScalar(p.scale * fade);
      _mat4.compose(_vec3B, _quat, _scale);
      this.shardInstanced.setMatrixAt(i, _mat4);
      this.shardInstanced.setColorAt(i, _color.setHex(p.color));
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;
    if (this.shardInstanced.instanceColor) this.shardInstanced.instanceColor.needsUpdate = true;

    this.rainInstanced.visible = this.rainIntensity > 0.05;
    if (this.rainInstanced.visible) {
      const count = this.rainInstanced.count;
      const fallSpeed = 28 + this.rainIntensity * 16;
      const windX = this.tornado.active ? 9 : 2.5;
      _euler.set(0.08, 0, -windX * 0.025);
      _quat.setFromEuler(_euler);
      _scale.set(1, 0.7 + this.rainIntensity * 0.75, 1);

      for (let i = 0; i < count; i++) {
        let oy = this.rainOffsets[i * 3 + 1] - fallSpeed * dt;
        if (oy < 0) oy = 32;
        this.rainOffsets[i * 3 + 1] = oy;

        _vec3B.set(this.vehicle.x + this.rainOffsets[i * 3], oy, this.vehicle.z + this.rainOffsets[i * 3 + 2]);
        _mat4.compose(_vec3B, _quat, _scale);
        this.rainInstanced.setMatrixAt(i, _mat4);
      }
      this.rainInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(dt: number, spec: typeof CAR_SPECS[CarId]): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const shake = this.trauma * this.trauma * 0.55;
    const shakeX = (Math.random() - 0.5) * shake;
    const shakeY = (Math.random() - 0.5) * shake;

    if (this.phase === 'title') {
      this.titleTourAngle += dt * 0.14;
      const radius = spec.isTransit ? 16.5 : 8.4;
      const tx = this.vehicle.x + Math.sin(this.titleTourAngle) * radius;
      const tz = this.vehicle.z + Math.cos(this.titleTourAngle) * radius;
      this.camera.position.set(tx, spec.isTransit ? 4.4 : 2.55, tz);
      this.camera.lookAt(this.vehicle.x, spec.isTransit ? 1.8 : 1.0, this.vehicle.z - 1.5);
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
      return;
    }

    const sinH = Math.sin(this.vehicle.heading);
    const cosH = Math.cos(this.vehicle.heading);
    const fwdX = -sinH;
    const fwdZ = -cosH;
    const rightX = cosH;
    const rightZ = -sinH;

    const speedKmh = Math.abs(this.vehicle.speed) * 3.6;
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 68 + Math.min(8, speedKmh * 0.03)
        : 60 + Math.min(12, speedKmh * 0.045);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'cockpit') {
      const [ex, ey, ez] = spec.eyeOffset;
      _vec3A.set(
        this.vehicle.x + rightX * ex - fwdX * ez,
        this.vehicle.y + ey + this.vehicle.pitch * -0.35 + shakeY * 0.35,
        this.vehicle.z + rightZ * ex - fwdZ * ez
      );
      this.camera.position.copy(_vec3A);
      const lookYaw = this.vehicle.heading + this.mouseLookYaw;
      this.camera.lookAt(
        _vec3A.x - Math.sin(lookYaw) * 20,
        _vec3A.y - 0.8 + Math.sin(this.mouseLookPitch) * 14 + this.vehicle.pitch * 8,
        _vec3A.z - Math.cos(lookYaw) * 20
      );
    } else if (this.cameraMode === 'hood') {
      _vec3A.set(
        this.vehicle.x + fwdX * (spec.length * 0.36),
        this.vehicle.y + (spec.isTransit ? 2.55 : spec.hoodHeight + 0.42) + shakeY * 0.4,
        this.vehicle.z + fwdZ * (spec.length * 0.36)
      );
      this.camera.position.copy(_vec3A);
      this.camera.lookAt(
        this.vehicle.x + fwdX * 30,
        this.vehicle.y + (spec.isTransit ? 1.8 : spec.hoodHeight - 0.1),
        this.vehicle.z + fwdZ * 30
      );
    } else {
      const baseDist = spec.isAir ? 13.5 : spec.isRail ? 17.5 : spec.bodyStyle === 'bus' ? 14.2 : 7.8;
      const dist = baseDist + Math.min(2.6, speedKmh * 0.008);
      const height = spec.isAir ? 4.8 : spec.isRail ? 4.35 : spec.bodyStyle === 'bus' ? 3.85 : 2.65 + (spec.bodyStyle === 'suv' ? 0.6 : 0);
      const sideBias = spec.isTransit ? 2.45 : 0;
      const gy = getTerrainHeight(this.vehicle.x - fwdX * dist, this.vehicle.z - fwdZ * dist, this.biome);
      _vec3B.set(
        this.vehicle.x - fwdX * dist + rightX * (sideBias + Math.sin(this.mouseLookYaw) * 3.8),
        Math.max(gy + 1.4, this.vehicle.y + height),
        this.vehicle.z - fwdZ * dist + rightZ * (sideBias + Math.sin(this.mouseLookYaw) * 3.8)
      );
      _vec3C.set(
        this.vehicle.x + fwdX * 9,
        this.vehicle.y + (spec.isAir ? 1.5 : spec.isTransit ? 1.85 : 1.15),
        this.vehicle.z + fwdZ * 9
      );
      const damp = 1 - Math.exp(-(spec.isAir ? 6.2 : 8.4) * dt);
      this.camPos.lerp(_vec3B, damp);
      this.camLook.lerp(_vec3C, damp);
      this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
      this.camera.lookAt(this.camLook);
    }
  }

  private pushHudSnapshot(force: boolean): void {
    void force;
    const spec = CAR_SPECS[this.carId];
    this.blipsCache.length = 0;

    for (const c of this.traffic.cars) {
      if (c.mesh.visible && Math.hypot(c.x - this.vehicle.x, c.z - this.vehicle.z) < 125) {
        this.blipsCache.push({ x: c.x, z: c.z, heading: c.heading, kind: 'traffic' });
      }
    }
    for (const ai of this.traffic.aiTransit) {
      if (Math.hypot(ai.x - this.vehicle.x, ai.z - this.vehicle.z) < 150) {
        this.blipsCache.push({ x: ai.x, z: ai.z, heading: ai.heading, kind: 'transit' });
      }
    }
    if (this.biome === 'city') {
      for (const s of this.city.getNearbyStops(this.vehicle.x, this.vehicle.z, 135)) {
        this.blipsCache.push({ x: s.x, z: s.z, heading: 0, kind: s.kind === 'tram' ? 'tram_stop' : 'stop' });
      }
    }
    if (this.tornado.active) {
      this.blipsCache.push({ x: this.tornado.x, z: this.tornado.z, heading: 0, kind: 'tornado' });
    }

    const gearStr = spec.isAir
      ? this.vehicle.y > getTerrainHeight(this.vehicle.x, this.vehicle.z, this.biome) + 0.5 ? 'AIR' : 'GND'
      : spec.isRail
        ? this.vehicle.speed < -0.5 ? 'R' : this.vehicle.speed > 0.4 ? 'D' : 'N'
        : this.vehicle.gear === -1 ? 'R' : this.vehicle.gear === 0 ? 'N' : String(this.vehicle.gear);

    const gyNow = getTerrainHeight(this.vehicle.x, this.vehicle.z, this.biome);
    this.onHudUpdate({
      phase: this.phase,
      gameMode: this.gameMode,
      biome: this.biome,
      money: this.money,
      upgrades: { ...this.upgrades },
      busRouteId: this.busRouteId,
      speedKmh: Math.round(Math.abs(this.vehicle.speed) * 3.6),
      altitudeM: Math.max(0, Math.round(this.vehicle.y - gyNow)),
      rpm: Math.round(this.vehicle.rpm),
      maxRpm: spec.maxRpm,
      gear: gearStr,
      cameraMode: this.cameraMode,
      weather: this.weather,
      timePreset: this.timePreset,
      timeOfDay: this.timeOfDay,
      autoCycleTime: this.settings.autoCycleTime,
      carId: this.carId,
      paintColor: this.paintColor,
      headlightsOn: this.headlightsOn,
      wipersOn: this.wipersOn,
      doorsOpen: this.doorsOpen,
      passengersOnboard: this.passengersOnboard,
      nearbyStopName: this.nearbyStopName,
      damage: { ...this.damage },
      tornadoActive: this.tornado.active,
      tornadoDistance: this.tornado.active
        ? Math.round(Math.hypot(this.tornado.x - this.vehicle.x, this.tornado.z - this.vehicle.z))
        : 0,
      brokenWindows: this.brokenWindows,
      distanceKm: this.distanceMeters / 1000,
      steerAngle: this.lastSteerInput,
      gamepadConnected: this.gamepadConnected,
      gamepadName: this.gamepadName,
      virtualWheelEnabled: this.virtualWheelEnabled,
      muted: this.audio.isMuted(),
      playerX: this.vehicle.x,
      playerZ: this.vehicle.z,
      playerHeading: this.vehicle.heading,
      fps: Math.round(this.fpsSmooth),
      blips: this.blipsCache,
      chunkSize: CHUNK_SIZE,
      roadWidth: ROAD_WIDTH,
      settings: { ...this.settings },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnected);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver.disconnect();

    this.mirrorTargetRear?.dispose();
    this.mirrorTargetSideL?.dispose();
    this.mirrorTargetSideR?.dispose();
    this.city.dispose();
    this.traffic.dispose();
    this.playerRig.dispose();
    this.skyDome.dispose();
    this.tornadoVisual.dispose();
    this.windshieldOverlay.dispose();
    this.textures.dispose();
    this.wetAsphaltMat.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
