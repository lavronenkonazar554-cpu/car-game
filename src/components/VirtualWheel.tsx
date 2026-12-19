import React, { useRef, useState } from 'react';

interface VirtualWheelProps {
  visible: boolean;
  externalAngle: number; // -1..1 from USB steering wheel / keyboard
  onSteerChange: (angle: number) => void;
}

export const VirtualWheel: React.FC<VirtualWheelProps> = ({
  visible,
  externalAngle,
  onSteerChange,
}) => {
  const [dragging, setDragging] = useState(false);
  const [localAngle, setLocalAngle] = useState(0);
  const startAngleRef = useRef(0);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!visible) return null;

  const displayAngleDeg = (dragging ? localAngle : externalAngle) * 145;

  const getPointerAngle = (e: React.PointerEvent<HTMLDivElement>) => {
    return Math.atan2(e.clientY - centerRef.current.y, e.clientX - centerRef.current.x);
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    startAngleRef.current = getPointerAngle(e) - localAngle * 2.2;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const raw = (getPointerAngle(e) - startAngleRef.current) / 2.2;
    const clamped = Math.max(-1, Math.min(1, raw));
    setLocalAngle(clamped);
    onSteerChange(clamped);
  };

  const handleUp = () => {
    setDragging(false);
    setLocalAngle(0);
    onSteerChange(0);
  };

  return (
    <div className="fixed bottom-24 left-6 z-20 pointer-events-auto flex flex-col items-center gap-1.5">
      <div
        role="slider"
        aria-label="Виртуальный руль"
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round((dragging ? localAngle : externalAngle) * 100)}
        tabIndex={0}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        className="w-32 h-32 rounded-full cursor-grab active:cursor-grabbing flex items-center justify-center touch-none"
        style={{
          transform: `rotate(${displayAngleDeg}deg)`,
          transition: dragging ? 'none' : 'transform 120ms ease-out',
        }}
      >
        <svg viewBox="0 0 120 120" className="w-full h-full drop-shadow-2xl">
          <circle
            cx="60"
            cy="60"
            r="50"
            fill="rgba(11,15,22,0.55)"
            stroke="#1e242e"
            strokeWidth="12"
          />
          <circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.5"
          />
          {/* Top center racing marker */}
          <rect x="56" y="4" width="8" height="12" rx="2" fill="#f59e0b" />
          {/* Spokes */}
          <path d="M14 58 L106 58" stroke="#2d3542" strokeWidth="10" />
          <path d="M60 58 L60 106" stroke="#2d3542" strokeWidth="10" />
          <circle cx="60" cy="60" r="14" fill="#131820" stroke="#f59e0b" strokeWidth="2" />
        </svg>
      </div>
      <span className="text-[11px] font-medium text-slate-300 hud-text-shadow">
        Тяните руль влево/вправо
      </span>
    </div>
  );
};
