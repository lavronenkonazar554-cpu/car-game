import React from 'react';
import { BUS_ROUTES, CAR_ORDER, CAR_PAINTS, CAR_SPECS, CarId } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRepair: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  distanceKm: number;
  brokenWindows: number;
  damagePct: number;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRepair,
  onRestart,
  onReturnTitle,
  distanceKm,
  brokenWindows,
  damagePct,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="hud-surface rounded-xl p-6 w-full max-w-sm flex flex-col gap-5"
      >
        <div>
          <h2
            id="pause-title"
            className="text-2xl font-bold text-white tracking-wide"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Пауза
          </h2>
          <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 tabular-nums">
            <span>Пробег: {distanceKm.toFixed(1)} км</span>
            <span>·</span>
            <span>Стёкла: {brokenWindows}</span>
            <span>·</span>
            <span>Урон: {damagePct}%</span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0b0f16] font-bold text-sm cursor-pointer transition-colors"
          >
            Продолжить
          </button>
          <button
            type="button"
            onClick={() => {
              onRepair();
              onResume();
            }}
            className="hud-btn w-full py-2.5 rounded-md text-slate-100 font-semibold text-sm cursor-pointer"
          >
            Починить автомобиль
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="hud-btn w-full py-2.5 rounded-md text-slate-200 font-medium text-sm cursor-pointer"
          >
            Начать заново
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 rounded-md text-slate-400 hover:text-slate-100 font-medium text-sm cursor-pointer transition-colors"
          >
            В главное меню
          </button>
        </div>
      </div>
    </div>
  );
};

interface GarageModalProps {
  selectedCar: CarId;
  selectedColor: string;
  busRouteId: string;
  onSelectCar: (id: CarId) => void;
  onSelectColor: (hex: string) => void;
  onSelectBusRoute: (routeId: string) => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  selectedCar,
  selectedColor,
  busRouteId,
  onSelectCar,
  onSelectColor,
  onSelectBusRoute,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/65">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="garage-title"
        className="hud-surface rounded-xl p-5 md:p-6 w-full max-w-5xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2
              id="garage-title"
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Выбор транспорта
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Спорткары, Гелик, автобусы с маршрутами, трамвай и вертолёт
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hud-btn px-4 py-2 rounded-md text-xs font-semibold text-slate-100 cursor-pointer"
          >
            Готово
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {CAR_ORDER.map((id) => {
            const spec = CAR_SPECS[id];
            const active = selectedCar === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCar(id)}
                className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-sm md:text-[15px] whitespace-nowrap" style={{ fontFamily: 'var(--font-display)' }}>
                    {spec.name}
                  </span>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">{spec.category}</span>
                </div>
                <p className="text-xs text-slate-400 mb-2.5 leading-snug">{spec.description}</p>
                <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] font-mono text-slate-300 tabular-nums whitespace-nowrap">
                  <span>{spec.topSpeedKmh} км/ч</span>
                  <span>·</span>
                  <span>{spec.mass >= 10000 ? `${(spec.mass / 1000).toFixed(1)} т` : `${spec.mass} кг`}</span>
                  {spec.isAir ? (
                    <>
                      <span>·</span>
                      <span className="text-sky-300">воздух</span>
                    </>
                  ) : spec.isRail ? (
                    <>
                      <span>·</span>
                      <span className="text-cyan-300">рельсы</span>
                    </>
                  ) : (
                    <>
                      <span>·</span>
                      <span>{spec.gears} пер.</span>
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {selectedCar === 'city_bus' && (
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-white/10">
            <span className="text-xs font-semibold text-slate-300">Маршрут автобуса</span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {BUS_ROUTES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSelectBusRoute(r.id)}
                  className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border transition-colors ${
                    busRouteId === r.id
                      ? 'text-white border-amber-400'
                      : 'text-slate-200 border-white/15 bg-white/5 hover:bg-white/10'
                  }`}
                  style={busRouteId === r.id ? { backgroundColor: r.color } : undefined}
                >
                  {r.code} · {r.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-white/10">
          <span className="text-xs font-semibold text-slate-300">Цвет кузова</span>
          <div className="flex items-center gap-2">
            {CAR_PAINTS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Цвет ${hex}`}
                onClick={() => onSelectColor(hex)}
                className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                  selectedColor.toLowerCase() === hex.toLowerCase()
                    ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0b0f16] scale-110'
                    : 'border border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
