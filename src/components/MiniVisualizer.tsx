import { useEffect, useRef } from 'react';
import { audioEngine } from '../lib/audioEngine';

interface MiniVisualizerProps {
  active: boolean;
  enabled: boolean;
  width?: number;
  height?: number;
  bars?: number;
  className?: string;
}

export function MiniVisualizer({
  active,
  enabled,
  width = 88,
  height = 28,
  bars = 16,
  className = '',
}: MiniVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const buffer = new Uint8Array(new ArrayBuffer(64));
    let rafId = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const hasSignal = active && enabled && audioEngine.getFrequencyData(buffer);
      const gap = 2;
      const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        const binIndex = Math.min(buffer.length - 1, Math.floor((i / bars) * 32));
        const normalized = hasSignal ? buffer[binIndex] / 255 : 0.08;
        const barH = Math.max(2, Math.round(normalized * (height - 2)));
        const x = i * (barWidth + gap);
        const y = height - barH;
        ctx.fillStyle = active && enabled ? (normalized > 0.68 ? '#EDB857' : '#E5A93C') : 'rgba(255,255,255,0.18)';
        ctx.fillRect(x, y, barWidth, barH);
      }

      if (active && enabled) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, enabled, width, height, bars]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className}
      aria-label="Audio spectrum analyzer"
    />
  );
}
