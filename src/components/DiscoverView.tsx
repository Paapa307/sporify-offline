import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Globe,
  Play,
  Plus,
  Search,
  WifiOff,
} from 'lucide-react';
import { CustomPlugin, Track } from '../types/music';
import { formatBytes, formatTime, safeExternalHref } from '../lib/formatters';
import { TrackArtwork } from './TrackArtwork';

interface DiscoverViewProps {
  archiveEnabled: boolean;
  audiusEnabled: boolean;
  customPlugins: CustomPlugin[];
  isOnline: boolean;
  offlineOnly: boolean;
  onAddTrack: (track: Track, playNow?: boolean) => void;
  onSaveTrackOffline: (track: Track) => Promise<void>;
  onOpenPlugins: () => void;
}

interface ArchiveCollectionItem {
  identifier: string;
  title: string;
  artist: string;
  year: string;
  downloads: number;
  coverUrl: string;
  externalUrl: string;
}

interface RemoteAudioItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  source: 'archive' | 'audius' | 'url';
  format?: string;
  fileSize?: number;
  directUrl: string;
  externalUrl: string;
}

type ProviderTab = 'audius' | 'archive' | `custom:${string}`;

export function DiscoverView({
  archiveEnabled,
  audiusEnabled,
  customPlugins,
  isOnline,
  offlineOnly,
  onAddTrack,
  onSaveTrackOffline,
  onOpenPlugins,
}: DiscoverViewProps) {
  const defaultTab: ProviderTab = audiusEnabled
    ? 'audius'
    : archiveEnabled
      ? 'archive'
      : customPlugins.find((p) => p.enabled)
        ? `custom:${customPlugins.find((p) => p.enabled)!.id}`
        : 'audius';

  const [tab, setTab] = useState<ProviderTab>(defaultTab);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [audiusTracks, setAudiusTracks] = useState<RemoteAudioItem[]>([]);
  const [archiveCollections, setArchiveCollections] = useState<ArchiveCollectionItem[]>([]);
  const [selectedArchiveAlbum, setSelectedArchiveAlbum] = useState<string | null>(null);
  const [archiveTracks, setArchiveTracks] = useState<RemoteAudioItem[]>([]);
  const [customTracks, setCustomTracks] = useState<RemoteAudioItem[]>([]);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const enabledCustom = customPlugins.filter((p) => p.enabled);

  const loadAudiusTrending = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/audius/trending');
      const data = (await resp.json()) as { items?: RemoteAudioItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not load Audius trending tracks.');
      setAudiusTracks(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Audius.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadArchiveSearch = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    setSelectedArchiveAlbum(null);
    setArchiveTracks([]);
    try {
      const resp = await fetch(`/api/archive/search?q=${encodeURIComponent(q)}`);
      const data = (await resp.json()) as { items?: ArchiveCollectionItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not search Internet Archive.');
      setArchiveCollections(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Internet Archive.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCustomFeed = useCallback(async (feedUrl: string) => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`/api/custom-plugin/fetch?url=${encodeURIComponent(feedUrl)}`);
      const data = (await resp.json()) as { items?: RemoteAudioItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Failed to load custom plugin feed.');
      setCustomTracks(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Custom plugin error.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOnline || offlineOnly) return;
    if (tab === 'audius' && audiusEnabled && audiusTracks.length === 0) {
      loadAudiusTrending();
    } else if (tab === 'archive' && archiveEnabled && archiveCollections.length === 0) {
      loadArchiveSearch('');
    } else if (tab.startsWith('custom:')) {
      const id = tab.slice('custom:'.length);
      const plugin = enabledCustom.find((p) => p.id === id);
      if (plugin) loadCustomFeed(plugin.feedUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, isOnline, offlineOnly]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (tab === 'audius') {
      if (!q) {
        loadAudiusTrending();
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const resp = await fetch(`/api/audius/search?q=${encodeURIComponent(q)}`);
        const data = (await resp.json()) as { items?: RemoteAudioItem[]; error?: string };
        if (!resp.ok) throw new Error(data.error || 'Search failed.');
        setAudiusTracks(data.items ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search error.');
      } finally {
        setLoading(false);
      }
    } else if (tab === 'archive') {
      loadArchiveSearch(q);
    }
  };

  const openArchiveItem = async (identifier: string, title: string) => {
    setLoading(true);
    setError(null);
    setSelectedArchiveAlbum(title);
    try {
      const resp = await fetch(`/api/archive/tracks/${encodeURIComponent(identifier)}`);
      const data = (await resp.json()) as { items?: RemoteAudioItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not load audio files.');
      setArchiveTracks(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load item files.');
    } finally {
      setLoading(false);
    }
  };

  const mapToTrack = (item: RemoteAudioItem): Track => ({
    id: item.id,
    title: item.title,
    artist: item.artist,
    album: item.album,
    duration: item.duration || 0,
    coverUrl: item.coverUrl,
    source: item.source,
    format: item.format || 'MP3',
    fileSize: item.fileSize,
    directUrl: item.directUrl,
    externalUrl: item.externalUrl,
    addedAt: Date.now(),
  });

  const handleSaveOffline = async (item: RemoteAudioItem) => {
    setSavingIds((prev) => new Set(prev).add(item.id));
    try {
      await onSaveTrackOffline(mapToTrack(item));
      setSavedIds((prev) => new Set(prev).add(item.id));
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  if (!isOnline || offlineOnly) {
    return (
      <div className="py-16 px-6 rounded-xl border border-white/10 bg-[#16181D] text-center max-w-lg mx-auto mt-8">
        <WifiOff className="w-8 h-8 text-[#E5A93C] mx-auto mb-3" />
        <h2 className="font-display text-xl font-semibold text-[#F4F4F6]">Offline Mode Active</h2>
        <p className="text-sm text-[#A0A4B0] mt-2">
          Online discovery plugins are paused while offline. Your local files, studio WAVs, and saved downloads remain playable in your Library.
        </p>
      </div>
    );
  }

  const renderTrackList = (items: RemoteAudioItem[]) => {
    if (items.length === 0) {
      return (
        <p className="text-xs text-[#6C717F] py-8">
          No audio tracks found. Try another search term.
        </p>
      );
    }
    return (
      <div className="divide-y divide-white/[0.06] border-t border-white/8">
        {items.map((item) => {
          const track = mapToTrack(item);
          const href = safeExternalHref(item.externalUrl);
          const isSaving = savingIds.has(item.id);
          const isSaved = savedIds.has(item.id);
          return (
            <div
              key={item.id}
              className="py-2.5 px-2 flex items-center justify-between gap-4 hover:bg-white/[0.03] rounded-md"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <TrackArtwork src={item.coverUrl} alt={item.title} className="w-10 h-10 rounded" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F6] truncate">{item.title}</div>
                  <div className="text-xs text-[#A0A4B0] truncate">
                    {item.artist} · {item.format || 'MP3'}
                    {item.fileSize ? ` · ${formatBytes(item.fileSize)}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono-tabular text-xs text-[#6C717F] mr-1 hidden sm:inline">
                  {item.duration > 0 ? formatTime(item.duration) : '—'}
                </span>
                <button
                  type="button"
                  onClick={() => onAddTrack(track, true)}
                  className="p-2 rounded-md bg-[#E5A93C]/15 text-[#E5A93C] hover:bg-[#E5A93C] hover:text-[#0E0F12] transition-colors cursor-pointer"
                  title="Stream now"
                  aria-label={`Play ${item.title}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveOffline(item)}
                  disabled={isSaving}
                  className="px-2.5 py-1.5 rounded-md border border-white/12 text-xs text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  title="Download to PC and save offline in WaveDesk"
                >
                  {isSaved ? (
                    <Check className="w-3.5 h-3.5 text-[#1DB954]" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">
                    {isSaving ? 'Saving...' : isSaved ? 'Offline' : 'Save Offline'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddTrack(track, false)}
                  className="p-2 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/8 cursor-pointer"
                  title="Bookmark in library"
                  aria-label={`Add ${item.title} to library`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                {href && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-md text-[#6C717F] hover:text-[#F4F4F6]"
                    aria-label="Open source page"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/8">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#E5A93C]">
            <Globe className="w-3.5 h-3.5" />
            <span>Open Music Plugins</span>
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">
            Discover &amp; Save Offline
          </h1>
          <p className="text-sm text-[#A0A4B0] mt-1">
            Search free, legal open audio catalogs (Audius &amp; Internet Archive) with zero API keys — stream with the EQ or save real MP3s offline.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPlugins}
          className="px-3.5 py-2 rounded-lg border border-white/12 text-xs font-medium text-[#F4F4F6] hover:bg-white/6 cursor-pointer whitespace-nowrap shrink-0"
        >
          Manage / Add Plugins
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#16181D] rounded-lg border border-white/8 overflow-x-auto w-fit">
          {audiusEnabled && (
            <button
              type="button"
              onClick={() => setTab('audius')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                tab === 'audius' ? 'bg-white/12 text-[#F4F4F6]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
              }`}
            >
              Audius Open Music
            </button>
          )}
          {archiveEnabled && (
            <button
              type="button"
              onClick={() => setTab('archive')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                tab === 'archive' ? 'bg-white/12 text-[#F4F4F6]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
              }`}
            >
              Internet Archive
            </button>
          )}
          {enabledCustom.map((cp) => (
            <button
              key={cp.id}
              type="button"
              onClick={() => setTab(`custom:${cp.id}`)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                tab === `custom:${cp.id}`
                  ? 'bg-white/12 text-[#F4F4F6]'
                  : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
              }`}
            >
              {cp.name}
            </button>
          ))}
        </div>

        {(tab === 'audius' || tab === 'archive') && (
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full md:max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#6C717F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  tab === 'audius'
                    ? 'Search Audius artists or genres'
                    : 'Search Archive.org concerts, jazz, lo-fi...'
                }
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#16181D] border border-white/10 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0E0F12] text-xs font-semibold hover:bg-[#EDB857] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Search
            </button>
          </form>
        )}
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg border border-[#E03E3E]/40 bg-[#E03E3E]/10 text-xs text-[#F4F4F6]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-lg bg-[#16181D] animate-pulse" />
          ))}
        </div>
      ) : tab === 'audius' ? (
        renderTrackList(audiusTracks)
      ) : tab === 'archive' ? (
        selectedArchiveAlbum ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setSelectedArchiveAlbum(null);
                setArchiveTracks([]);
              }}
              className="text-xs text-[#A0A4B0] hover:text-[#F4F4F6] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Archive results
            </button>
            <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
              {selectedArchiveAlbum}
            </h2>
            {renderTrackList(archiveTracks)}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {archiveCollections.map((col) => (
              <button
                key={col.identifier}
                type="button"
                onClick={() => openArchiveItem(col.identifier, col.title)}
                className="flex items-center gap-3.5 p-3 rounded-xl border border-white/8 bg-[#16181D] hover:bg-[#1D2027] text-left transition-colors cursor-pointer"
              >
                <TrackArtwork src={col.coverUrl} alt={col.title} className="w-16 h-16 rounded-md" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F6] line-clamp-1">{col.title}</div>
                  <div className="text-xs text-[#A0A4B0] truncate mt-0.5">{col.artist}</div>
                  <div className="text-[11px] text-[#6C717F] mt-1 font-mono-tabular">
                    {col.year ? `${col.year} · ` : ''}
                    {col.downloads.toLocaleString()} downloads
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : (
        renderTrackList(customTracks)
      )}
    </div>
  );
}
