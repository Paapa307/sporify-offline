import { X, RotateCcw } from 'lucide-react';
import { EQ_BANDS, EQ_PRESETS } from '../types/music';
import { MiniVisualizer } from './MiniVisualizer';

interface EqualizerModalProps {
  open: boolean;
  onClose: () => void;
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  gains: number[];
  onChangeGains: (next: number[]) => void;
  preampDb: number;
  onChangePreamp: (db: number) => void;
  activePreset: string;
  onSelectPreset: (name: string) => void;
  isPlaying: boolean;
}

function formatFreq(freq: number): string {
  return freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
}

export function EqualizerModal({
  open,
  onClose,
  enabled,
  onToggleEnabled,
  gains,
  onChangeGains,
  preampDb,
  onChangePreamp,
  activePreset,
  onSelectPreset,
  isPlaying,
}: EqualizerModalProps) {
  if (!open) return null;

  const updateBand = (index: number, val: number) => {
    const next = [...gains];
    next[index] = val;
    onChangeGains(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="10-Band Audio Equalizer"
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#16181D] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/8">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F4F4F6]">10-Band Equalizer</h2>
            <p className="text-xs text-[#A0A4B0] mt-1">
              Applies to local files, studio WAV tracks, and direct audio streams.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onToggleEnabled(!enabled)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                enabled
                  ? 'bg-[#E5A93C] text-[#0E0F12]'
                  : 'bg-white/8 text-[#A0A4B0] hover:text-[#F4F4F6]'
              }`}
            >
              {enabled ? 'EQ On' : 'EQ Bypassed'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/8 transition-colors cursor-pointer"
              aria-label="Close equalizer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {Object.keys(EQ_PRESETS).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePreset === preset
                    ? 'bg-white/15 text-[#F4F4F6]'
                    : 'text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectPreset('Flat');
              onChangePreamp(0);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="mt-6 flex items-center gap-6 overflow-x-auto pb-2">
          <div className="flex flex-col items-center gap-2 pr-5 border-r border-white/8 shrink-0">
            <span className="font-mono-tabular text-[11px] text-[#E5A93C]">
              {preampDb > 0 ? `+${preampDb}` : preampDb} dB
            </span>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={preampDb}
              onChange={(e) => onChangePreamp(Number(e.target.value))}
              className="eq-slider"
              aria-label="Preamp gain"
            />
            <span className="text-[11px] text-[#A0A4B0]">Preamp</span>
          </div>

          <div className="grid grid-cols-10 gap-3 flex-1 min-w-[440px]">
            {EQ_BANDS.map((freq, idx) => {
              const val = gains[idx] ?? 0;
              return (
                <div key={freq} className="flex flex-col items-center gap-2">
                  <span className="font-mono-tabular text-[11px] text-[#A0A4B0]">
                    {val > 0 ? `+${val}` : val}
                  </span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={val}
                    disabled={!enabled}
                    onChange={(e) => updateBand(idx, Number(e.target.value))}
                    className="eq-slider disabled:opacity-40"
                    aria-label={`${formatFreq(freq)} Hz band`}
                  />
                  <span className="font-mono-tabular text-[11px] text-[#6C717F]">
                    {formatFreq(freq)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-white/8 flex items-center justify-between gap-4">
          <span className="text-xs text-[#6C717F]">Output spectrum</span>
          <MiniVisualizer active={isPlaying} enabled={true} width={280} height={36} bars={32} />
        </div>
      </div>
    </div>
  );
}
