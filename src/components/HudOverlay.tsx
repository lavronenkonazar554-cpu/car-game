import React, { useEffect, useState } from 'react';
import {
  Camera,
  CarFront,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudLightning,
  CloudRain,
  Disc3,
  DoorOpen,
  Lightbulb,
  Moon,
  Pause,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Tornado,
  Users,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  BIOME_LABELS,
  BUS_ROUTES,
  CameraMode,
  CAR_SPECS,
  GameMode,
  HudSnapshot,
  TimePreset,
  UpgradeState,
  WeatherMode,
  WorldBiome,
  WorldSettings,
} from '../game/types';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  onCycleCamera: () => void;
  onOpenGarage: () => void;
  onSetTimePreset: (preset: TimePreset) => void;
  onSetTimeOfDay: (hour: number) => void;
  onSetWeather: (weather: WeatherMode) => void;
  onSetBiome: (biome: WorldBiome) => void;
  onSetGameMode: (mode: GameMode) => void;
  onSetBusRoute: (routeId: string) => void;
  onBuyUpgrade: (key: keyof UpgradeState) => void;
  onToggleTornado: () => void;
  onToggleHeadlights: () => void;
  onToggleWipers: () => void;
  onToggleDoors: () => void;
  onToggleVirtualWheel: () => void;
  onUpdateSettings: (partial: Partial<WorldSettings>) => void;
  onRepair: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Сзади',
  cockpit: 'Салон',
  hood: 'Капот',
};

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string; icon: React.ReactNode }> = [
  { id: 'clear', label: 'Ясно', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'rain', label: 'Дождь', icon: <CloudRain className="w-3.5 h-3.5" /> },
  { id: 'storm', label: 'Шторм', icon: <CloudLightning className="w-3.5 h-3.5" /> },
  { id: 'fog', label: 'Туман', icon: <CloudFog className="w-3.5 h-3.5" /> },
];

const TIME_OPTIONS: Array<{ id: TimePreset; label: string; icon: React.ReactNode }> = [
  { id: 'dawn', label: 'Утро', icon: <Sunrise className="w-3.5 h-3.5" /> },
  { id: 'day', label: 'День', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'sunset', label: 'Закат', icon: <Sunset className="w-3.5 h-3.5" /> },
  { id: 'night', label: 'Ночь', icon: <Moon className="w-3.5 h-3.5" /> },
];

function formatHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  onCycleCamera,
  onOpenGarage,
  onSetTimePreset,
  onSetTimeOfDay,
  onSetWeather,
  onSetBiome,
  onSetGameMode,
  onSetBusRoute,
  onBuyUpgrade,
  onToggleTornado,
  onToggleHeadlights,
  onToggleWipers,
  onToggleDoors,
  onToggleVirtualWheel,
  onUpdateSettings,
  onRepair,
  onToggleMute,
  onPause,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'main' | 'weather' | 'world' | 'settings'>('main');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') setDockOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const rpmFrac = Math.max(0, Math.min(1, hud.rpm / Math.max(1000, hud.maxRpm)));
  const damagePct = Math.round(hud.damage.total * 100);
  const carSpec = CAR_SPECS[hud.carId];

  const arcLen = 190;
  const arcOffset = arcLen * (1 - rpmFrac);

  const blurClick = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5 hud-text-shadow">
          <div className="flex items-baseline gap-2.5 text-slate-100">
            <span
              className="text-lg font-bold tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {carSpec.name}
            </span>
            <span className="text-xs text-slate-300 tabular-nums">
              {formatHour(hud.timeOfDay)}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-xs text-slate-300 tabular-nums">
              {hud.distanceKm.toFixed(1)} км
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-xs text-sky-300">{BIOME_LABELS[hud.biome]}</span>
            {hud.gameMode === 'realistic' && (
              <>
                <span className="text-slate-500">·</span>
                <span className="text-xs font-bold text-emerald-300 tabular-nums">
                  {hud.money.toLocaleString('ru-RU')} ₽
                </span>
              </>
            )}
            {hud.brokenWindows > 0 && (
              <>
                <span className="text-slate-500">·</span>
                <span className="text-xs text-sky-300 tabular-nums">
                  Стёкла: {hud.brokenWindows}
                </span>
              </>
            )}
          </div>

          {carSpec.isAir && (
            <div className="flex items-center gap-2 text-xs font-medium text-sky-200 tabular-nums">
              <span>ВЫС. {hud.altitudeM} м</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">[Пробел/Q] ↑ · [Shift/Z] ↓ · WASD</span>
            </div>
          )}

          {carSpec.isTransit && (
            <div className="flex items-center gap-3 text-xs font-medium text-sky-200">
              {hud.carId === 'city_bus' && (
                <span className="font-bold text-amber-300">
                  № {(BUS_ROUTES.find((r) => r.id === hud.busRouteId) ?? BUS_ROUTES[0]).code}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Users className="w-3.5 h-3.5 text-amber-400" />
                Пассажиров: {hud.passengersOnboard}
              </span>
              {hud.nearbyStopName && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-amber-300">
                    Остановка «{hud.nearbyStopName}»{hud.doorsOpen ? '' : ' — [O] двери'}
                  </span>
                </>
              )}
            </div>
          )}

          {hud.tornadoActive && (
            <div className="inline-flex items-center gap-2 text-xs font-bold text-red-300 tracking-wide">
              <Tornado className="w-4 h-4 text-red-400" />
              <span>ТОРНАДО · {hud.tornadoDistance} м</span>
            </div>
          )}

          {hud.gamepadConnected && (
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
              <Disc3 className="w-3.5 h-3.5" />
              <span>Руль подключён</span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2.5">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Включить звук' : 'Выключить звук'}
              onClick={blurClick(onToggleMute)}
              className="hud-btn w-9 h-9 rounded-md flex items-center justify-center text-slate-200 cursor-pointer"
              title="Звук [M]"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Починить машину"
              onClick={blurClick(onRepair)}
              className={`hud-btn w-9 h-9 rounded-md flex items-center justify-center cursor-pointer ${
                damagePct > 10 ? 'text-amber-400 border-amber-500/40' : 'text-slate-200'
              }`}
              title="Ремонт [F]"
            >
              <Wrench className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Пауза"
              onClick={blurClick(onPause)}
              className="hud-btn w-9 h-9 rounded-md flex items-center justify-center text-slate-200 cursor-pointer"
              title="Пауза [Esc / P]"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          <Minimap hud={hud} />
        </div>
      </div>

      {/* BOTTOM ROW */}
      <div className="flex items-end justify-between gap-4">
        <div className="hidden md:flex flex-col gap-1 min-w-[140px]">
          {damagePct > 0 && (
            <div className="hud-surface px-3 py-2 rounded-md">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1">
                <span>Повреждения</span>
                <span className={damagePct > 55 ? 'text-red-400 tabular-nums' : 'text-amber-400 tabular-nums'}>
                  {damagePct}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${damagePct}%`,
                    backgroundColor: damagePct > 55 ? '#ef4444' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Center: Unified Collapsible Control Dock */}
        <div className="flex flex-col items-center gap-1.5 pointer-events-auto max-w-[min(900px,94vw)]">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurClick(() => setDockOpen((v) => !v))}
            className="hud-btn px-3 py-1 rounded-md text-[11px] font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            aria-expanded={dockOpen}
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{dockOpen ? 'Скрыть панель [H]' : 'Панель управления [H]'}</span>
          </button>

          {dockOpen && (
            <div className="hud-surface rounded-lg p-1.5 flex flex-col gap-1.5">
              {/* Single-line tabs + quick actions */}
              <div className="flex items-center justify-center gap-1 flex-nowrap overflow-x-auto">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={blurClick(() => setActiveTab('main'))}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeTab === 'main' ? 'bg-amber-500 text-[#0b0f16]' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Авто и мир
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={blurClick(() => setActiveTab('weather'))}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeTab === 'weather' ? 'bg-amber-500 text-[#0b0f16]' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Погода
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={blurClick(() => setActiveTab('world'))}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeTab === 'world' ? 'bg-amber-500 text-[#0b0f16]' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  Мир / Тюнинг
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={blurClick(() => setActiveTab('settings'))}
                  className={`px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                    activeTab === 'settings' ? 'bg-amber-500 text-[#0b0f16]' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Настройки</span>
                </button>

                <div className="w-px h-5 bg-white/15 mx-1" />

                {activeTab === 'main' && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onCycleCamera)}
                      className="hud-btn px-2.5 py-1.5 rounded text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5 text-amber-400" />
                      <span>{CAMERA_LABELS[hud.cameraMode]} [C]</span>
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onOpenGarage)}
                      className="hud-btn px-2.5 py-1.5 rounded text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CarFront className="w-3.5 h-3.5 text-sky-400" />
                      <span>Транспорт [V]</span>
                    </button>
                    {carSpec.isTransit && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={blurClick(onToggleDoors)}
                        className={`hud-btn px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          hud.doorsOpen ? 'text-emerald-300 border-emerald-400/50 bg-emerald-950/60' : 'text-slate-100'
                        }`}
                      >
                        <DoorOpen className="w-3.5 h-3.5" />
                        <span>{hud.doorsOpen ? 'Закрыть [O]' : 'Двери [O]'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onToggleHeadlights)}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        hud.headlightsOn ? 'text-amber-300 border-amber-400/40' : 'text-slate-300'
                      }`}
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>Фары [E]</span>
                    </button>
                    {!carSpec.isRail && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={blurClick(onToggleVirtualWheel)}
                        className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          hud.virtualWheelEnabled ? 'text-amber-300 border-amber-400/40' : 'text-slate-300'
                        }`}
                      >
                        <Disc3 className="w-3.5 h-3.5" />
                        <span>Руль</span>
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onToggleTornado)}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        hud.tornadoActive
                          ? 'bg-red-600/85 border-red-400 text-white'
                          : 'text-red-300 border-red-500/35 hover:bg-red-950/60'
                      }`}
                    >
                      <Tornado className="w-3.5 h-3.5" />
                      <span>{hud.tornadoActive ? 'Стоп [T]' : 'Торнадо [T]'}</span>
                    </button>
                  </>
                )}

                {activeTab === 'weather' && (
                  <>
                    {WEATHER_OPTIONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        tabIndex={-1}
                        onClick={blurClick(() => onSetWeather(w.id))}
                        className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          hud.weather === w.id ? 'text-sky-300 border-sky-400/50 bg-sky-950/60' : 'text-slate-300'
                        }`}
                      >
                        {w.icon}
                        <span>{w.label}</span>
                      </button>
                    ))}
                    <div className="w-px h-5 bg-white/15 mx-0.5" />
                    {TIME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        tabIndex={-1}
                        onClick={blurClick(() => onSetTimePreset(t.id))}
                        className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          hud.timePreset === t.id ? 'text-amber-300 border-amber-400/50 bg-amber-950/50' : 'text-slate-300'
                        }`}
                      >
                        {t.icon}
                        <span>{t.label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(onToggleWipers)}
                      className={`hud-btn px-2 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        hud.wipersOn ? 'text-sky-300' : 'text-slate-400'
                      }`}
                    >
                      Дворники
                    </button>
                  </>
                )}

                {activeTab === 'world' && (
                  <>
                    {(['city', 'village', 'field', 'highway'] as WorldBiome[]).map((b) => (
                      <button
                        key={b}
                        type="button"
                        tabIndex={-1}
                        onClick={blurClick(() => onSetBiome(b))}
                        className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                          hud.biome === b ? 'text-sky-300 border-sky-400/50 bg-sky-950/60' : 'text-slate-300'
                        }`}
                      >
                        {BIOME_LABELS[b]}
                      </button>
                    ))}
                    <div className="w-px h-5 bg-white/15 mx-0.5" />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() =>
                        onSetGameMode(hud.gameMode === 'sandbox' ? 'realistic' : 'sandbox')
                      )}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        hud.gameMode === 'realistic'
                          ? 'text-emerald-300 border-emerald-400/50 bg-emerald-950/50'
                          : 'text-slate-300'
                      }`}
                    >
                      {hud.gameMode === 'realistic' ? 'Реалистичный' : 'Свободный'}
                    </button>
                    {hud.carId === 'city_bus' &&
                      BUS_ROUTES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          tabIndex={-1}
                          onClick={blurClick(() => onSetBusRoute(r.id))}
                          className={`hud-btn px-2 py-1 rounded text-xs font-bold cursor-pointer whitespace-nowrap ${
                            hud.busRouteId === r.id ? 'border-amber-400 text-white' : 'text-slate-300'
                          }`}
                          style={hud.busRouteId === r.id ? { backgroundColor: r.color } : undefined}
                        >
                          №{r.code}
                        </button>
                      ))}
                  </>
                )}

                {activeTab === 'settings' && (
                  <>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() => onUpdateSettings({ showYellowLines: !hud.settings.showYellowLines }))}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        hud.settings.showYellowLines ? 'text-amber-300 border-amber-400/40' : 'text-slate-400'
                      }`}
                    >
                      Жёлтая разметка
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() => onUpdateSettings({ showTramRails: !hud.settings.showTramRails }))}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        hud.settings.showTramRails ? 'text-sky-300 border-sky-400/40' : 'text-slate-400'
                      }`}
                    >
                      Рельсы и провода
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() => onUpdateSettings({ boardingEnabled: !hud.settings.boardingEnabled }))}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        hud.settings.boardingEnabled ? 'text-emerald-300 border-emerald-400/40' : 'text-slate-400'
                      }`}
                    >
                      Посадка людей
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() => onUpdateSettings({ autoCycleTime: !hud.settings.autoCycleTime }))}
                      className={`hud-btn px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                        hud.settings.autoCycleTime ? 'text-amber-300 border-amber-400/40' : 'text-slate-400'
                      }`}
                    >
                      Авто-сутки
                    </button>
                  </>
                )}
              </div>

              {activeTab === 'weather' && (
                <div className="flex items-center gap-3 px-2 pt-0.5 pb-1">
                  <label htmlFor="time-slider" className="text-[11px] text-slate-400 whitespace-nowrap">
                    Час суток
                  </label>
                  <input
                    id="time-slider"
                    type="range"
                    min={0}
                    max={23.9}
                    step={0.1}
                    value={hud.timeOfDay}
                    onChange={(e) => onSetTimeOfDay(Number(e.target.value))}
                    className="vektor-slider flex-1"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-slate-200 w-10 text-right">
                    {formatHour(hud.timeOfDay)}
                  </span>
                </div>
              )}

              {activeTab === 'world' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-2 pt-0.5 pb-1 text-[11px]">
                  {(
                    [
                      ['engine', 'Двигатель'],
                      ['grip', 'Шины'],
                      ['brakes', 'Тормоза'],
                      ['armor', 'Броня'],
                    ] as Array<[keyof UpgradeState, string]>
                  ).map(([key, label]) => {
                    const lvl = hud.upgrades[key];
                    const cost = 500 + lvl * 450;
                    const maxed = lvl >= 5;
                    const canAfford = hud.gameMode === 'sandbox' || hud.money >= cost;
                    return (
                      <button
                        key={key}
                        type="button"
                        tabIndex={-1}
                        disabled={maxed || !canAfford}
                        onClick={blurClick(() => onBuyUpgrade(key))}
                        className={`hud-btn px-2.5 py-1.5 rounded flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          !maxed && canAfford ? 'hover:border-amber-400/60' : ''
                        }`}
                      >
                        <span className="font-semibold text-slate-200">
                          {label} <span className="text-amber-400">{lvl}/5</span>
                        </span>
                        <span className="font-mono text-emerald-300 whitespace-nowrap">
                          {maxed ? 'МАКС' : hud.gameMode === 'sandbox' ? 'Беспл.' : `${cost} ₽`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1.5 px-2 pt-0.5 pb-1 text-[11px]">
                  <div className="flex items-center gap-2">
                    <label htmlFor="traffic-slider" className="text-slate-400 whitespace-nowrap">
                      Трафик
                    </label>
                    <input
                      id="traffic-slider"
                      type="range"
                      min={0}
                      max={26}
                      step={1}
                      value={hud.settings.trafficDensity}
                      onChange={(e) => onUpdateSettings({ trafficDensity: Number(e.target.value) })}
                      className="vektor-slider flex-1"
                    />
                    <span className="font-mono tabular-nums text-slate-200 w-5 text-right">
                      {hud.settings.trafficDensity}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="wet-slider" className="text-slate-400 whitespace-nowrap">
                      Лужи
                    </label>
                    <input
                      id="wet-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={hud.settings.wetnessOverride === null ? 50 : Math.round(hud.settings.wetnessOverride * 100)}
                      onChange={(e) => onUpdateSettings({ wetnessOverride: Number(e.target.value) / 100 })}
                      className="vektor-slider flex-1"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={blurClick(() =>
                        onUpdateSettings({ wetnessOverride: hud.settings.wetnessOverride === null ? 0.85 : null })
                      )}
                      className="font-mono tabular-nums text-sky-300 cursor-pointer whitespace-nowrap"
                    >
                      {hud.settings.wetnessOverride === null ? 'Авто' : `${Math.round(hud.settings.wetnessOverride * 100)}%`}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="spd-slider" className="text-slate-400 whitespace-nowrap">
                      Цикл
                    </label>
                    <input
                      id="spd-slider"
                      type="range"
                      min={0.2}
                      max={4}
                      step={0.2}
                      value={hud.settings.timeSpeed}
                      onChange={(e) => onUpdateSettings({ timeSpeed: Number(e.target.value) })}
                      className="vektor-slider flex-1"
                    />
                    <span className="font-mono tabular-nums text-slate-200 w-7 text-right">
                      {hud.settings.timeSpeed.toFixed(1)}×
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right: Automotive Speedometer + Tachometer Arc */}
        <div className="hud-surface rounded-lg px-4 py-3 flex items-center gap-3.5 min-w-[168px]">
          <div className="relative w-[84px] h-[54px]">
            <svg viewBox="0 0 110 70" className="w-full h-full overflow-visible">
              <path
                d="M 10 60 A 45 45 0 0 1 100 60"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path
                d="M 10 60 A 45 45 0 0 1 100 60"
                fill="none"
                stroke={carSpec.isRail ? '#22d3ee' : rpmFrac > 0.85 ? '#ef4444' : '#f59e0b'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={arcOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-0.5">
              <span
                className="text-3xl font-extrabold leading-none text-white tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
                data-testid="speedometer-value"
              >
                {hud.speedKmh}
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                км/ч
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center border-l border-white/12 pl-3">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {carSpec.isRail ? 'Реж.' : 'Пер.'}
            </span>
            <span
              className={`text-3xl font-extrabold leading-none tabular-nums ${
                carSpec.isRail ? 'text-cyan-400' : 'text-amber-400'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.gear}
            </span>
            <span className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
              {(hud.rpm / 1000).toFixed(1)}к
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
