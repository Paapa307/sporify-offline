import { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, X } from 'lucide-react';
import { Track } from '../types/music';
import { safeExternalHref, sourceLabel } from '../lib/formatters';

interface ExternalPlayerPanelProps {
  track: Track | null;
  onClose: () => void;
}

export function ExternalPlayerPanel({ track, onClose }: ExternalPlayerPanelProps) {
  const [minimized, setMinimized] = useState(false);

  if (!track || !track.embedUrl) return null;
  const shouldRender =
    track.source === 'youtube' || (track.source === 'spotify' && !track.previewUrl);
  if (!shouldRender) return null;

  const embedSrc = safeExternalHref(track.embedUrl);
  if (!embedSrc) return null;
  const extHref = safeExternalHref(track.externalUrl);

  const isYouTube = track.source === 'youtube';

  return (
    <div className="shrink-0 border-t border-white/10 bg-[#121317] px-4 lg:px-6 py-2.5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span
            className={`font-medium shrink-0 ${isYouTube ? 'text-[#E03E3E]' : 'text-[#1DB954]'}`}
          >
            {sourceLabel(track.source)} Player
          </span>
          <span className="text-[#6C717F]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#F4F4F6] truncate">{track.title}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {extHref && (
            <a
              href={extHref}
              target="_blank"
              rel="noreferrer"
              className="p-1.5 rounded text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/8"
              title="Open externally"
              aria-label="Open track externally"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="p-1.5 rounded text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/8 cursor-pointer"
            aria-label={minimized ? 'Expand player' : 'Minimize player'}
          >
            {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#A0A4B0] hover:text-[#E03E3E] hover:bg-white/8 cursor-pointer"
            aria-label="Close embedded player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="mt-2.5 max-w-2xl">
          {isYouTube ? (
            <div className="aspect-video max-h-[220px] w-full rounded-lg overflow-hidden bg-black border border-white/10">
              <iframe
                key={embedSrc}
                src={embedSrc}
                title={track.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <iframe
              key={embedSrc}
              src={embedSrc}
              title={track.title}
              className="w-full h-[80px] rounded-lg border-0 bg-[#16181D]"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          )}
        </div>
      )}
    </div>
  );
}
