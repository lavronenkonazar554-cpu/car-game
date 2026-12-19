import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import {
  CAR_SPECS,
  CarId,
  DEFAULT_UPGRADES,
  DEFAULT_WORLD_SETTINGS,
  GameMode,
  HudSnapshot,
  TimePreset,
  UpgradeState,
  WeatherMode,
  WorldBiome,
  WorldSettings,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { HudOverlay } from './components/HudOverlay';
import { GarageModal, PauseModal } from './components/PauseModal';
import { VirtualWheel } from './components/VirtualWheel';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  gameMode: 'sandbox',
  biome: 'city',
  money: 2500,
  upgrades: { ...DEFAULT_UPGRADES },
  busRouteId: 'r04',
  speedKmh: 0,
  altitudeM: 0,
  rpm: 900,
  maxRpm: CAR_SPECS.apex_gt.maxRpm,
  gear: 'N',
  cameraMode: 'chase',
  weather: 'rain',
  timePreset: 'sunset',
  timeOfDay: 18.6,
  autoCycleTime: false,
  carId: 'apex_gt',
  paintColor: CAR_SPECS.apex_gt.color,
  headlightsOn: true,
  wipersOn: true,
  doorsOpen: false,
  passengersOnboard: 0,
  nearbyStopName: null,
  damage: { front: 0, rear: 0, left: 0, right: 0, windshield: 0, engine: 0, total: 0 },
  tornadoActive: false,
  tornadoDistance: 0,
  brokenWindows: 0,
  distanceKm: 0,
  steerAngle: 0,
  gamepadConnected: false,
  gamepadName: '',
  virtualWheelEnabled: false,
  muted: false,
  playerX: 4.95,
  playerZ: -26,
  playerHeading: 0,
  fps: 60,
  blips: [],
  chunkSize: 96,
  roadWidth: 18,
  settings: { ...DEFAULT_WORLD_SETTINGS },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [garageOpen, setGarageOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new GameEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.startGame();
  }, []);

  const handleCycleCamera = useCallback(() => engineRef.current?.cycleCamera(), []);
  const handleSetTimePreset = useCallback((p: TimePreset) => engineRef.current?.setTimePreset(p), []);
  const handleSetTimeOfDay = useCallback((h: number) => engineRef.current?.setTimeOfDay(h), []);
  const handleSetWeather = useCallback((w: WeatherMode) => engineRef.current?.setWeather(w), []);
  const handleToggleTornado = useCallback(() => engineRef.current?.toggleTornado(), []);
  const handleToggleHeadlights = useCallback(() => engineRef.current?.toggleHeadlights(), []);
  const handleToggleWipers = useCallback(() => engineRef.current?.toggleWipers(), []);
  const handleToggleDoors = useCallback(() => engineRef.current?.toggleDoors(), []);
  const handleUpdateSettings = useCallback((partial: Partial<WorldSettings>) => {
    engineRef.current?.updateSettings(partial);
  }, []);
  const handleToggleVirtualWheel = useCallback(() => {
    engineRef.current?.setVirtualWheelEnabled(!hud.virtualWheelEnabled);
  }, [hud.virtualWheelEnabled]);
  const handleVirtualSteer = useCallback((a: number) => engineRef.current?.setVirtualSteer(a), []);
  const handleRepair = useCallback(() => engineRef.current?.repairCar(), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handlePause = useCallback(() => engineRef.current?.togglePause(), []);
  const handleRestart = useCallback(() => engineRef.current?.restartRun(), []);
  const handleReturnTitle = useCallback(() => {
    setGarageOpen(false);
    engineRef.current?.returnToTitle();
  }, []);
  const handleSelectCar = useCallback((id: CarId) => engineRef.current?.setCar(id), []);
  const handleSelectColor = useCallback((hex: string) => engineRef.current?.setPaintColor(hex), []);
  const handleSetGameMode = useCallback((m: GameMode) => engineRef.current?.setGameMode(m), []);
  const handleSetBiome = useCallback((b: WorldBiome) => engineRef.current?.setBiome(b), []);
  const handleSetBusRoute = useCallback((r: string) => engineRef.current?.setBusRoute(r), []);
  const handleBuyUpgrade = useCallback((k: keyof UpgradeState) => engineRef.current?.buyUpgrade(k), []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#090c10]">
      {/* Isolated WebGL canvas mount point (never re-rendered on HUD state updates) */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-0" />

      {hud.phase === 'title' && !garageOpen && (
        <TitleScreen
          gameMode={hud.gameMode}
          biome={hud.biome}
          onSelectMode={handleSetGameMode}
          onSelectBiome={handleSetBiome}
          onStart={handleStart}
          onOpenGarage={() => setGarageOpen(true)}
        />
      )}

      {hud.phase === 'playing' && !garageOpen && (
        <>
          <HudOverlay
            hud={hud}
            onCycleCamera={handleCycleCamera}
            onOpenGarage={() => setGarageOpen(true)}
            onSetTimePreset={handleSetTimePreset}
            onSetTimeOfDay={handleSetTimeOfDay}
            onSetWeather={handleSetWeather}
            onSetBiome={handleSetBiome}
            onSetGameMode={handleSetGameMode}
            onSetBusRoute={handleSetBusRoute}
            onBuyUpgrade={handleBuyUpgrade}
            onToggleTornado={handleToggleTornado}
            onToggleHeadlights={handleToggleHeadlights}
            onToggleWipers={handleToggleWipers}
            onToggleDoors={handleToggleDoors}
            onToggleVirtualWheel={handleToggleVirtualWheel}
            onUpdateSettings={handleUpdateSettings}
            onRepair={handleRepair}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
          />
          <VirtualWheel
            visible={hud.virtualWheelEnabled}
            externalAngle={hud.steerAngle}
            onSteerChange={handleVirtualSteer}
          />
        </>
      )}

      {hud.phase === 'paused' && !garageOpen && (
        <PauseModal
          onResume={handlePause}
          onRepair={handleRepair}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
          distanceKm={hud.distanceKm}
          brokenWindows={hud.brokenWindows}
          damagePct={Math.round(hud.damage.total * 100)}
        />
      )}

      {garageOpen && (
        <GarageModal
          selectedCar={hud.carId}
          selectedColor={hud.paintColor}
          busRouteId={hud.busRouteId}
          onSelectCar={handleSelectCar}
          onSelectColor={handleSelectColor}
          onSelectBusRoute={handleSetBusRoute}
          onClose={() => setGarageOpen(false)}
        />
      )}
    </main>
  );
}
