import { useState } from 'react';
import { CheckCircle2, Download, FileAudio, Link2, Trash2, XCircle } from 'lucide-react';
import { DownloadRecord, Track } from '../types/music';
import { formatBytes, sourceLabel } from '../lib/formatters';

interface DownloadsViewProps {
  downloads: DownloadRecord[];
  tracks: Track[];
  onDownloadFromUrl: (url: string, title?: string) => Promise<void>;
  onDownloadTrack: (track: Track) => void;
  onExportLibraryM3u: () => void;
  onClearHistory: () => void;
}

export function DownloadsView({
  downloads,
  tracks,
  onDownloadFromUrl,
  onDownloadTrack,
  onExportLibraryM3u,
  onClearHistory,
}: DownloadsViewProps) {
  const [url, setUrl] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const downloadableTracks = tracks.filter(
    (t) =>
      t.source === 'starter' ||
      t.source === 'local' ||
      t.source === 'url' ||
      t.source === 'archive' ||
      t.source === 'audius',
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await onDownloadFromUrl(trimmed, customTitle.trim() || undefined);
      setUrl('');
      setCustomTitle('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/8">
        <div>
          <div className="text-xs text-[#E5A93C]">Download Manager</div>
          <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">
            Downloads &amp; Offline Files
          </h1>
          <p className="text-sm text-[#A0A4B0] mt-1">
            Save direct audio URLs to your PC and library, download studio WAV files, or export M3U playlists.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportLibraryM3u}
          className="px-3.5 py-2 rounded-lg border border-white/12 text-xs font-medium text-[#F4F4F6] hover:bg-white/6 flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export Library (.m3u)
        </button>
      </div>

      {/* Direct Audio URL Downloader */}
      <section className="rounded-xl border border-white/8 bg-[#16181D] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#F4F4F6]">
          <Link2 className="w-4 h-4 text-[#E5A93C]" />
          <span>Download Direct Audio URL</span>
        </div>
        <p className="text-xs text-[#A0A4B0]">
          Supports direct MP3, WAV, OGG, FLAC, M4A, and AAC links (up to 50 MB). Downloaded files are saved both to your computer and into your WaveDesk offline library.
        </p>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-2.5">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/song.mp3"
            required
            className="px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E5A93C]"
          />
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Track title (optional)"
            className="px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E5A93C]"
          />
          <button
            type="submit"
            disabled={submitting || !url.trim()}
            className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0E0F12] text-sm font-semibold hover:bg-[#EDB857] disabled:opacity-40 transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {submitting ? 'Downloading...' : 'Download'}
          </button>
        </form>
        {formError && <p className="text-xs text-[#E03E3E]">{formError}</p>}
      </section>

      {/* Quick Download Library Files */}
      {downloadableTracks.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F4F4F6]">
            Ready for Download ({downloadableTracks.length})
          </h2>
          <div className="divide-y divide-white/[0.06] border-t border-white/8">
            {downloadableTracks.map((track) => (
              <div
                key={track.id}
                className="py-2.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] px-2 rounded-md"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileAudio className="w-4 h-4 text-[#E5A93C] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F6] truncate">{track.title}</div>
                    <div className="text-xs text-[#A0A4B0] truncate">
                      {track.artist} · {track.format || 'AUDIO'} · {formatBytes(track.fileSize)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDownloadTrack(track)}
                  className="px-3 py-1.5 rounded-md border border-white/12 text-xs text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save to PC
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Transfer History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#F4F4F6]">Transfer History</h2>
          {downloads.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-[#A0A4B0] hover:text-[#F4F4F6] flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear history
            </button>
          )}
        </div>

        {downloads.length === 0 ? (
          <div className="py-10 rounded-xl border border-dashed border-white/12 text-center text-xs text-[#6C717F]">
            No downloads yet. Save a studio track, local file, or direct audio URL above to track it here.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-t border-white/8">
            {downloads.map((dl) => (
              <div key={dl.id} className="py-3 px-2 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F6] truncate">{dl.title}</div>
                    <div className="text-xs text-[#A0A4B0] flex items-center gap-1.5">
                      <span>{sourceLabel(dl.source)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{dl.format}</span>
                      {dl.bytesLoaded ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">
                            {formatBytes(dl.bytesLoaded)}
                            {dl.bytesTotal ? ` / ${formatBytes(dl.bytesTotal)}` : ''}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {dl.status === 'completed' && (
                      <span className="flex items-center gap-1 text-[#1DB954]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Saved
                      </span>
                    )}
                    {dl.status === 'failed' && (
                      <span className="flex items-center gap-1 text-[#E03E3E]">
                        <XCircle className="w-3.5 h-3.5" />
                        Failed
                      </span>
                    )}
                    {dl.status === 'downloading' && (
                      <span className="font-mono-tabular text-[#E5A93C]">{dl.progress}%</span>
                    )}
                  </div>
                </div>
                {dl.status === 'downloading' && (
                  <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#E5A93C] transition-all duration-150"
                      style={{ width: `${Math.max(4, dl.progress)}%` }}
                    />
                  </div>
                )}
                {dl.error && <p className="text-xs text-[#E03E3E]">{dl.error}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
