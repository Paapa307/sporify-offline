import { ArrowDown, ArrowUp, Play, Shuffle, Trash2, X } from 'lucide-react';
import { Track } from '../types/music';
import { formatTime, sourceLabel } from '../lib/formatters';
import { TrackArtwork } from './TrackArtwork';

interface QueueViewProps {
  queue: Track[];
  currentTrackId: string | null;
  onPlayTrack: (track: Track) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onRemoveItem: (index: number) => void;
  onClearQueue: () => void;
  onShuffleQueue: () => void;
}

export function QueueView({
  queue,
  currentTrackId,
  onPlayTrack,
  onMoveItem,
  onRemoveItem,
  onClearQueue,
  onShuffleQueue,
}: QueueViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/8">
        <div>
          <div className="text-xs text-[#E5A93C]">Playback</div>
          <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">Play Queue</h1>
          <p className="text-sm text-[#A0A4B0] mt-1">
            <span className="font-mono-tabular">{queue.length}</span>{' '}
            {queue.length === 1 ? 'track' : 'tracks'} queued across Local, Spotify, and YouTube sources.
          </p>
        </div>

        {queue.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onShuffleQueue}
              className="px-3 py-1.5 rounded-lg border border-white/12 text-xs text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
            <button
              type="button"
              onClick={onClearQueue}
              className="px-3 py-1.5 rounded-lg border border-white/12 text-xs text-[#A0A4B0] hover:text-[#E03E3E] hover:bg-white/6 flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        )}
      </div>

      {queue.length === 0 ? (
        <div className="py-16 rounded-xl border border-dashed border-white/12 text-center text-xs text-[#6C717F]">
          Your play queue is empty. Click Play or Add to Queue on any track to build your session.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {queue.map((track, idx) => {
            const isCurrent = track.id === currentTrackId;
            return (
              <div
                key={`${track.id}-${idx}`}
                className={`py-2.5 px-3 flex items-center justify-between gap-4 rounded-md ${
                  isCurrent ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="font-mono-tabular text-xs text-[#6C717F] w-5 text-right shrink-0">
                    {idx + 1}
                  </span>
                  <TrackArtwork src={track.coverUrl} alt={track.title} className="w-10 h-10 rounded" />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium truncate ${
                        isCurrent ? 'text-[#E5A93C]' : 'text-[#F4F4F6]'
                      }`}
                    >
                      {track.title}
                    </div>
                    <div className="text-xs text-[#A0A4B0] truncate">
                      {track.artist} · {sourceLabel(track.source)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono-tabular text-xs text-[#6C717F] mr-2 hidden sm:inline">
                    {track.duration > 0 ? formatTime(track.duration) : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="p-1.5 rounded text-[#A0A4B0] hover:text-[#E5A93C] hover:bg-white/8 cursor-pointer"
                    aria-label={`Play ${track.title}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, -1)}
                    className="p-1.5 rounded text-[#6C717F] hover:text-[#F4F4F6] disabled:opacity-30 cursor-pointer"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => onMoveItem(idx, 1)}
                    className="p-1.5 rounded text-[#6C717F] hover:text-[#F4F4F6] disabled:opacity-30 cursor-pointer"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(idx)}
                    className="p-1.5 rounded text-[#6C717F] hover:text-[#E03E3E] cursor-pointer"
                    aria-label="Remove from queue"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
