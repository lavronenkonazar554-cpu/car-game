import React, { useEffect, useRef } from 'react';
import { HudSnapshot } from '../game/types';

interface MinimapProps {
  hud: HudSnapshot;
}

export const Minimap: React.FC<MinimapProps> = ({ hud }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const half = size / 2;
    const scale = 0.62; // px per meter

    ctx.clearRect(0, 0, size, size);

    // Circular radar background
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = 'rgba(12, 16, 23, 0.9)';
    ctx.fillRect(0, 0, size, size);

    // Rotate map relative to player heading (heading up)
    ctx.translate(half, half);
    ctx.rotate(hud.playerHeading);

    const chunk = hud.chunkSize;
    const roadW = hud.roadWidth * scale;
    const minGX = Math.floor((hud.playerX - 160) / chunk);
    const maxGX = Math.ceil((hud.playerX + 160) / chunk);
    const minGZ = Math.floor((hud.playerZ - 160) / chunk);
    const maxGZ = Math.ceil((hud.playerZ + 160) / chunk);

    // Draw city blocks & roads
    ctx.fillStyle = 'rgba(46, 56, 70, 0.95)';
    for (let gx = minGX; gx <= maxGX; gx++) {
      const rx = (gx * chunk - hud.playerX) * scale;
      ctx.fillRect(rx - roadW / 2, -220, roadW, 440);
    }
    for (let gz = minGZ; gz <= maxGZ; gz++) {
      const rz = (gz * chunk - hud.playerZ) * scale;
      ctx.fillRect(-220, rz - roadW / 2, 440, roadW);
    }

    // Center dashed grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    for (let gx = minGX; gx <= maxGX; gx++) {
      const rx = (gx * chunk - hud.playerX) * scale;
      ctx.beginPath();
      ctx.moveTo(rx, -220);
      ctx.lineTo(rx, 220);
      ctx.stroke();
    }
    for (let gz = minGZ; gz <= maxGZ; gz++) {
      const rz = (gz * chunk - hud.playerZ) * scale;
      ctx.beginPath();
      ctx.moveTo(-220, rz);
      ctx.lineTo(220, rz);
      ctx.stroke();
    }

    // Traffic, Transit, Stops & Tornado blips
    for (const blip of hud.blips) {
      const bx = (blip.x - hud.playerX) * scale;
      const bz = (blip.z - hud.playerZ) * scale;
      if (blip.kind === 'stop') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx - 2.5, bz - 2.5, 5, 5);
      } else if (blip.kind === 'tram_stop') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(bx, bz - 3.6);
        ctx.lineTo(bx + 3.6, bz);
        ctx.lineTo(bx, bz + 3.6);
        ctx.lineTo(bx - 3.6, bz);
        ctx.closePath();
        ctx.fill();
      } else if (blip.kind === 'transit') {
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#090c10';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, bz, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (blip.kind === 'traffic') {
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(bx, bz, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.kind === 'tornado') {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, bz, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.fill();
      }
    }

    ctx.restore();

    // Player heading chevron centered
    ctx.save();
    ctx.translate(half, half);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#090c10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Clean outer ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(half, half, half - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }, [hud]);

  return (
    <canvas
      ref={canvasRef}
      width={148}
      height={148}
      className="w-[128px] h-[128px] md:w-[144px] md:h-[144px] rounded-full shadow-2xl"
      aria-label="Мини-карта города"
    />
  );
};
