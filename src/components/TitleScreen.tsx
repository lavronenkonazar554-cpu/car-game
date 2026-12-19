import React from 'react';
import { BIOME_LABELS, GameMode, WorldBiome } from '../game/types';

interface TitleScreenProps {
  gameMode: GameMode;
  biome: WorldBiome;
  onSelectMode: (mode: GameMode) => void;
  onSelectBiome: (biome: WorldBiome) => void;
  onStart: () => void;
  onOpenGarage: () => void;
}

const BIOMES: WorldBiome[] = ['city', 'village', 'field', 'highway'];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  gameMode,
  biome,
  onSelectMode,
  onSelectBiome,
  onStart,
  onOpenGarage,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
      {/* Subtle scrim on left side only so center hero car remains 100% crisp and clear */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(8,11,16,0.78) 0%, rgba(8,11,16,0.34) 42%, rgba(8,11,16,0.0) 70%)',
        }}
      />

      {/* Top-Left Title Lockup over calm negative space */}
      <div className="relative z-10 max-w-md pt-4 md:pt-6 pointer-events-auto">
        <svg
          viewBox="0 0 380 86"
          className="w-72 md:w-96 h-auto mb-3"
          aria-label="VEKTOR"
          role="img"
        >
          <defs>
            <linearGradient id="vektorAccent" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          <path d="M4 18 L24 18 L40 62 L28 62 Z" fill="url(#vektorAccent)" />
          <path d="M28 18 L44 18 L52 40 L40 62 Z" fill="#f8fafc" />
          <text
            x="64"
            y="60"
            fill="#f8fafc"
            fontFamily="'Exo 2', 'Manrope', sans-serif"
            fontWeight="800"
            fontSize="58"
            letterSpacing="4"
          >
            VEKTOR
          </text>
          <rect x="65" y="70" width="248" height="3" fill="url(#vektorAccent)" />
        </svg>

        <p className="text-slate-200 text-sm md:text-base font-medium mb-5 hud-text-shadow max-w-sm leading-relaxed">
          Город, село с холмами, поле и шоссе. Реалистичный свет, авто, автобусы, трамваи и вертолёт.
        </p>

        {/* Mode & Location pickers */}
        <div className="flex flex-col gap-2.5 mb-6 max-w-sm">
          <div className="flex items-center gap-1.5">
            {(['sandbox', 'realistic'] as GameMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMode(m)}
                className={`px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
                  gameMode === m
                    ? 'bg-amber-500 text-[#0b0f16]'
                    : 'hud-btn text-slate-200'
                }`}
              >
                {m === 'sandbox' ? 'Свободный' : 'Реалистичный (₽)'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {BIOMES.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => onSelectBiome(b)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  biome === b
                    ? 'bg-sky-500/90 text-[#06101b] font-bold'
                    : 'hud-btn text-slate-300'
                }`}
              >
                {BIOME_LABELS[b]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-7 py-3.5 text-base font-bold text-[#0b0f16] bg-amber-500 hover:bg-amber-400 active:scale-[0.98] rounded-md shadow-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Начать поездку
          </button>
          <button
            type="button"
            onClick={onOpenGarage}
            className="hud-btn px-6 py-3.5 text-sm font-semibold text-slate-100 rounded-md cursor-pointer whitespace-nowrap"
          >
            Выбрать транспорт
          </button>
        </div>
      </div>

      {/* Bottom subtle contrast strip for single-line control hint */}
      <div
        className="fixed bottom-0 left-0 right-0 h-20 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(8,11,16,0.72) 0%, rgba(8,11,16,0.0) 100%)',
        }}
      />
      {/* Bottom single-line control hint */}
      <div className="relative z-10 text-xs md:text-sm text-slate-200 hud-text-shadow font-medium tracking-wide">
        WASD — езда/полёт · Пробел/Q ↑ Shift/Z ↓ (вертолёт) · C — камера · V — транспорт · O — двери · R — погода · T — торнадо · Esc — пауза
      </div>
    </div>
  );
};
