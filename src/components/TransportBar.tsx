import {
  Download,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RepeatMode, Track } from '../types/music';
import { formatTime, sourceLabel } from '../lib/formatters';
import { MiniVisualizer } from './MiniVisualizer';
import { TrackArtwork } from './TrackArtwork';

interface TransportBarProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  visualizerEnabled: boolean;
  eqEnabled: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onChangeVolume: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (trackId: string) => void;
  onOpenEq: () => void;
  onOpenQueue: () => void;
  onDownloadCurrent: (track: Track) => void;
}

export function TransportBar({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  visualizerEnabled,
  eqEnabled,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onOpenEq,
  onOpenQueue,
  onDownloadCurrent,
}: TransportBarProps) {
  const isExternalEmbed = Boolean(
    currentTrack &&
      (currentTrack.source === 'youtube' ||
        (currentTrack.source === 'spotify' && !currentTrack.previewUrl)),
  );
  const progressMax = duration > 0 ? duration : 100;
  const clampedTime = duration > 0 ? Math.min(currentTime, duration) : 0;

  return (
    <footer className="h-[84px] shrink-0 bg-[#121317] border-t border-white/8 px-4 lg:px-6 flex items-center justify-between gap-4 z-20">
      {/* Left: Now Playing */}
      <div className="flex items-center gap-3 min-w-0 w-[260px] lg:w-[300px]">
        {currentTrack ? (
          <>
            <TrackArtwork
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              className="w-12 h-12 rounded-md border border-white/10"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-[#F4F4F6] truncate">
                {currentTrack.title}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#A0A4B0] truncate">
                <span className="truncate">{currentTrack.artist}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 text-[#6C717F]">{sourceLabel(currentTrack.source)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleFavorite(currentTrack.id)}
              className={`p-2 rounded-md transition-colors cursor-pointer shrink-0 ${
                currentTrack.favorite
                  ? 'text-[#E5A93C]'
                  : 'text-[#6C717F] hover:text-[#F4F4F6]'
              }`}
              aria-label={currentTrack.favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Heart className="w-4 h-4" fill={currentTrack.favorite ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div className="text-xs text-[#6C717F]">Select a track to start listening</div>
        )}
      </div>

      {/* Center: Playback Controls & Timeline */}
      <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5 min-w-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              shuffle ? 'text-[#E5A93C]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
            }`}
            aria-label="Toggle shuffle"
            title="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onPrev}
            className="p-1.5 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] transition-colors cursor-pointer"
            aria-label="Previous track"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!currentTrack}
            className="w-9 h-9 rounded-full bg-[#E5A93C] text-[#0E0F12] flex items-center justify-center hover:bg-[#EDB857] transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            className="p-1.5 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] transition-colors cursor-pointer"
            aria-label="Next track"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              repeat !== 'off' ? 'text-[#E5A93C]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
            }`}
            aria-label={`Repeat mode: ${repeat}`}
            title={`Repeat: ${repeat}`}
          >
            {repeat === 'one' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="w-full flex items-center gap-2.5">
          <span className="font-mono-tabular text-[11px] text-[#A0A4B0] w-9 text-right shrink-0">
            {isExternalEmbed ? '--:--' : formatTime(clampedTime)}
          </span>
          <input
            type="range"
            min={0}
            max={progressMax}
            step={0.1}
            value={isExternalEmbed ? 0 : clampedTime}
            disabled={!currentTrack || isExternalEmbed}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-slider flex-1 disabled:opacity-40"
            aria-label="Seek timeline"
          />
          <span className="font-mono-tabular text-[11px] text-[#A0A4B0] w-9 shrink-0">
            {isExternalEmbed ? '--:--' : formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Right: Visualizer, EQ, Download, Queue, Volume */}
      <div className="hidden md:flex items-center justify-end gap-2 w-[260px] lg:w-[300px] shrink-0">
        {visualizerEnabled && (
          <MiniVisualizer
            active={isPlaying && !isExternalEmbed}
            enabled={visualizerEnabled}
            width={64}
            height={24}
            bars={12}
            className="hidden xl:block mr-1"
          />
        )}

        <button
          type="button"
          onClick={onOpenEq}
          className={`p-2 rounded-md transition-colors cursor-pointer ${
            eqEnabled ? 'text-[#E5A93C] hover:bg-white/6' : 'text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6'
          }`}
          aria-label="Open 10-band equalizer"
          title="Equalizer"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {currentTrack && (
          <button
            type="button"
            onClick={() => onDownloadCurrent(currentTrack)}
            className="p-2 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6 transition-colors cursor-pointer"
            aria-label="Download current track"
            title="Download"
          >
            <Download className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenQueue}
          className="p-2 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6 transition-colors cursor-pointer"
          aria-label="Open queue"
          title="Queue"
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 ml-1">
          <button
            type="button"
            onClick={onToggleMute}
            className="p-1.5 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] transition-colors cursor-pointer"
            aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="studio-slider w-20"
            aria-label="Volume"
          />
        </div>
      </div>
    </footer>
  );
}
