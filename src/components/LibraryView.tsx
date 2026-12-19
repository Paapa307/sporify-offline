import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileAudio,
  Heart,
  ListPlus,
  Pause,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Playlist, Track } from '../types/music';
import { formatBytes, formatTime, safeExternalHref, sourceLabel } from '../lib/formatters';
import { TrackArtwork } from './TrackArtwork';

interface LibraryViewProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  searchQuery: string;
  activePlaylist?: Playlist | null;
  playlists: Playlist[];
  onPlayTrack: (track: Track, listContext: Track[]) => void;
  onAddToQueue: (track: Track) => void;
  onToggleFavorite: (trackId: string) => void;
  onDownloadTrack: (track: Track) => void;
  onRemoveTrack: (trackId: string) => void;
  onImportFiles: (files: FileList | File[]) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
  onExportM3u: (name: string, list: Track[]) => void;
}

type SourceFilter = 'all' | 'local' | 'spotify' | 'youtube' | 'favorites';

export function LibraryView({
  tracks,
  currentTrackId,
  isPlaying,
  searchQuery,
  activePlaylist,
  playlists,
  onPlayTrack,
  onAddToQueue,
  onToggleFavorite,
  onDownloadTrack,
  onRemoveTrack,
  onImportFiles,
  onAddToPlaylist,
  onExportM3u,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<SourceFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (filter === 'local' && t.source !== 'local' && t.source !== 'starter' && t.source !== 'url')
        return false;
      if (filter === 'spotify' && t.source !== 'spotify') return false;
      if (filter === 'youtube' && t.source !== 'youtube') return false;
      if (filter === 'favorites' && !t.favorite) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
      );
    });
  }, [tracks, filter, searchQuery]);

  const featured = activePlaylist
    ? visibleTracks[0]
    : tracks.find((t) => t.id === currentTrackId) || tracks[0];

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className={`space-y-6 ${isDragging ? 'ring-1 ring-[#E5A93C] rounded-xl p-2 -m-2' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Header / Featured Anchor */}
      <section className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6 pb-6 border-b border-white/8">
        <div className="flex items-end gap-5 min-w-0">
          {featured ? (
            <TrackArtwork
              src={featured.coverUrl}
              alt={activePlaylist ? activePlaylist.name : featured.title}
              className="w-28 h-28 md:w-32 md:h-32 rounded-lg border border-white/10"
            />
          ) : (
            <div className="w-28 h-28 md:w-32 md:h-32 rounded-lg border border-white/10 bg-[#16181D] flex items-center justify-center text-[#6C717F] shrink-0">
              <FileAudio className="w-10 h-10" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs text-[#A0A4B0]">
              {activePlaylist ? 'Playlist' : 'Audio Library'}
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-[#F4F4F6] mt-1 truncate">
              {activePlaylist ? activePlaylist.name : 'Your Music'}
            </h1>
            <div className="flex items-center gap-2 text-xs text-[#A0A4B0] mt-2">
              <span className="font-mono-tabular">
                {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {activePlaylist
                  ? 'Exportable as M3U'
                  : 'Drop MP3, WAV, FLAC, OGG, or M4A anywhere'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {visibleTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayTrack(visibleTracks[0], visibleTracks)}
              className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0E0F12] text-sm font-semibold hover:bg-[#EDB857] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play All
            </button>
          )}
          {visibleTracks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onExportM3u(activePlaylist ? activePlaylist.name : 'WaveDesk Library', visibleTracks)
              }
              className="px-3.5 py-2 rounded-lg border border-white/12 text-sm text-[#F4F4F6] hover:bg-white/6 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export M3U
            </button>
          )}
        </div>
      </section>

      {/* Filter Tabs */}
      {!activePlaylist && (
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-[#16181D] rounded-lg border border-white/8 overflow-x-auto">
            {(
              [
                ['all', 'All Tracks'],
                ['local', 'Local & WAV'],
                ['spotify', 'Spotify'],
                ['youtube', 'YouTube'],
                ['favorites', 'Favorites'],
              ] as Array<[SourceFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-white/12 text-[#F4F4F6]'
                    : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#A0A4B0] hover:text-[#F4F4F6] transition-colors cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Add files from PC</span>
            <input
              type="file"
              accept="audio/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) onImportFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      )}

      {/* Track Table */}
      {visibleTracks.length === 0 ? (
        <div className="py-16 px-6 rounded-xl border border-dashed border-white/12 bg-[#16181D]/50 text-center">
          <FileAudio className="w-8 h-8 text-[#6C717F] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#F4F4F6]">
            {searchQuery
              ? 'No matching tracks found'
              : activePlaylist
                ? 'This playlist has no tracks yet'
                : 'No tracks in this view'}
          </p>
          <p className="text-xs text-[#A0A4B0] mt-1 max-w-sm mx-auto">
            {searchQuery
              ? 'Try clearing your search filter or check the Spotify and YouTube plugins.'
              : 'Import audio files from your computer, or add songs from the Spotify and YouTube plugins.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/8 text-xs font-medium text-[#6C717F]">
                <th className="py-2.5 pl-3 pr-2 w-10">#</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3 hidden md:table-cell">Album</th>
                <th className="py-2.5 px-3 hidden sm:table-cell">Source</th>
                <th className="py-2.5 px-3 hidden lg:table-cell text-right">Size</th>
                <th className="py-2.5 px-3 text-right w-16">Time</th>
                <th className="py-2.5 pl-2 pr-3 text-right w-36">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {visibleTracks.map((track, idx) => {
                const isCurrent = track.id === currentTrackId;
                const safeHref = safeExternalHref(track.externalUrl);
                return (
                  <tr
                    key={track.id}
                    className={`group transition-colors ${
                      isCurrent ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <td className="py-2.5 pl-3 pr-2">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, visibleTracks)}
                        className="w-6 h-6 flex items-center justify-center cursor-pointer"
                        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="w-3.5 h-3.5 text-[#E5A93C] fill-current" />
                        ) : (
                          <>
                            <span
                              className={`font-mono-tabular text-xs group-hover:hidden ${
                                isCurrent ? 'text-[#E5A93C]' : 'text-[#6C717F]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <Play className="w-3.5 h-3.5 text-[#F4F4F6] fill-current hidden group-hover:block" />
                          </>
                        )}
                      </button>
                    </td>

                    <td className="py-2.5 px-3 min-w-[200px]">
                      <div
                        className="flex items-center gap-3 cursor-pointer"
                        onClick={() => onPlayTrack(track, visibleTracks)}
                      >
                        <TrackArtwork
                          src={track.coverUrl}
                          alt={track.title}
                          className="w-10 h-10 rounded"
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-medium truncate max-w-[280px] ${
                              isCurrent ? 'text-[#E5A93C]' : 'text-[#F4F4F6]'
                            }`}
                          >
                            {track.title}
                          </div>
                          <div className="text-xs text-[#A0A4B0] truncate max-w-[280px]">
                            {track.artist}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 hidden md:table-cell text-xs text-[#A0A4B0] truncate max-w-[180px]">
                      {track.album}
                    </td>

                    <td className="py-2.5 px-3 hidden sm:table-cell text-xs text-[#A0A4B0] whitespace-nowrap">
                      <span>{sourceLabel(track.source)}</span>
                      {track.format && (
                        <>
                          <span className="mx-1.5 text-[#6C717F]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono-tabular text-[#6C717F]">{track.format}</span>
                        </>
                      )}
                    </td>

                    <td className="py-2.5 px-3 hidden lg:table-cell text-right font-mono-tabular text-xs text-[#6C717F] whitespace-nowrap">
                      {formatBytes(track.fileSize)}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono-tabular text-xs text-[#A0A4B0] whitespace-nowrap">
                      {track.duration > 0 ? formatTime(track.duration) : '—'}
                    </td>

                    <td className="py-2.5 pl-2 pr-3">
                      <div className="flex items-center justify-end gap-1 relative">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(track.id)}
                          className={`p-1.5 rounded hover:bg-white/8 transition-colors cursor-pointer ${
                            track.favorite
                              ? 'text-[#E5A93C]'
                              : 'text-[#6C717F] hover:text-[#F4F4F6]'
                          }`}
                          aria-label="Toggle favorite"
                          title="Favorite"
                        >
                          <Heart
                            className="w-3.5 h-3.5"
                            fill={track.favorite ? 'currentColor' : 'none'}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => onAddToQueue(track)}
                          className="p-1.5 rounded text-[#6C717F] hover:text-[#F4F4F6] hover:bg-white/8 transition-colors cursor-pointer"
                          aria-label="Add to queue"
                          title="Add to queue"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </button>

                        {playlists.length > 0 && !activePlaylist && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setMenuTrackId((prev) => (prev === track.id ? null : track.id))
                              }
                              className="p-1.5 rounded text-[#6C717F] hover:text-[#F4F4F6] hover:bg-white/8 transition-colors cursor-pointer"
                              aria-label="Add to playlist"
                              title="Add to playlist"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            {menuTrackId === track.id && (
                              <div className="absolute right-0 top-8 z-30 w-44 rounded-lg border border-white/12 bg-[#1D2027] p-1 shadow-xl">
                                {playlists.map((pl) => (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => {
                                      onAddToPlaylist(pl.id, track.id);
                                      setMenuTrackId(null);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 rounded text-xs text-[#F4F4F6] hover:bg-white/10 truncate cursor-pointer"
                                  >
                                    {pl.name}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => onDownloadTrack(track)}
                          className="p-1.5 rounded text-[#6C717F] hover:text-[#E5A93C] hover:bg-white/8 transition-colors cursor-pointer"
                          aria-label={`Download ${track.title}`}
                          title={
                            track.source === 'youtube' || track.source === 'spotify'
                              ? 'Export track info / open source'
                              : 'Download audio file'
                          }
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded text-[#6C717F] hover:text-[#F4F4F6] hover:bg-white/8 transition-colors"
                            title="Open source"
                            aria-label={`Open ${track.title} on source`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => onRemoveTrack(track.id)}
                          className="p-1.5 rounded text-[#6C717F] hover:text-[#E03E3E] hover:bg-white/8 transition-colors cursor-pointer"
                          aria-label={`Remove ${track.title}`}
                          title={activePlaylist ? 'Remove from playlist' : 'Remove from library'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
