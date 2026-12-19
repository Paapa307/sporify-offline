import { useState } from 'react';
import { Check, ExternalLink, Link2, Play, Plus, Search, Youtube } from 'lucide-react';
import { Track } from '../types/music';
import { safeExternalHref } from '../lib/formatters';
import { TrackArtwork } from './TrackArtwork';

interface YouTubeViewProps {
  enabled: boolean;
  apiConfigured: boolean;
  onAddTrack: (track: Track, playNow?: boolean) => void;
  onEnablePlugin: () => void;
}

interface RawYouTubeItem {
  id: string;
  youtubeId: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  externalUrl: string;
  embedUrl: string;
}

export function YouTubeView({
  enabled,
  apiConfigured,
  onAddTrack,
  onEnablePlugin,
}: YouTubeViewProps) {
  const [urlInput, setUrlInput] = useState('');
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<RawYouTubeItem[]>([]);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const mapToTrack = (item: RawYouTubeItem): Track => ({
    id: item.id,
    youtubeId: item.youtubeId,
    title: item.title,
    artist: item.artist,
    album: 'YouTube',
    duration: item.duration || 0,
    coverUrl: item.coverUrl,
    source: 'youtube',
    addedAt: Date.now(),
    externalUrl: item.externalUrl,
    embedUrl: item.embedUrl,
    format: 'STREAM',
  });

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setUrlError(null);
    setUrlLoading(true);
    try {
      const resp = await fetch(`/api/youtube/oembed?url=${encodeURIComponent(trimmed)}`);
      const data = (await resp.json()) as RawYouTubeItem & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not resolve YouTube video.');
      onAddTrack(mapToTrack(data), true);
      setUrlInput('');
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to import YouTube URL.');
    } finally {
      setUrlLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchError(null);
    setSearching(true);
    try {
      const resp = await fetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
      const data = (await resp.json()) as { items?: RawYouTubeItem[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'YouTube search failed.');
      setResults(data.items ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search error.');
    } finally {
      setSearching(false);
    }
  };

  if (!enabled) {
    return (
      <div className="py-16 px-6 rounded-xl border border-white/10 bg-[#16181D] text-center max-w-lg mx-auto mt-8">
        <Youtube className="w-8 h-8 text-[#6C717F] mx-auto mb-3" />
        <h2 className="font-display text-xl font-semibold text-[#F4F4F6]">YouTube Plugin Disabled</h2>
        <p className="text-sm text-[#A0A4B0] mt-2">
          Enable the YouTube plugin to import YouTube URLs, search music videos, and play them inside WaveDesk.
        </p>
        <button
          type="button"
          onClick={onEnablePlugin}
          className="mt-5 px-4 py-2 rounded-lg bg-[#E03E3E] text-white text-sm font-semibold hover:brightness-110 transition cursor-pointer"
        >
          Enable YouTube Plugin
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-6 border-b border-white/8">
        <div className="flex items-center gap-2 text-xs text-[#E03E3E]">
          <Youtube className="w-3.5 h-3.5" />
          <span>YouTube Plugin</span>
        </div>
        <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">
          YouTube Player &amp; Importer
        </h1>
        <p className="text-sm text-[#A0A4B0] mt-1">
          Import any YouTube link or video ID directly with zero setup, or search music via the YouTube Data API.
        </p>
      </div>

      {/* Instant URL Importer */}
      <section className="rounded-xl border border-white/8 bg-[#16181D] p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-[#F4F4F6]">
          <Link2 className="w-4 h-4 text-[#E03E3E]" />
          <span>Import YouTube Video URL or ID</span>
        </div>
        <p className="text-xs text-[#A0A4B0] mt-1">
          Works immediately with no API key required. Supports youtube.com, youtu.be, YouTube Music links, and 11-character video IDs.
        </p>
        <form onSubmit={handleImportUrl} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
            className="flex-1 px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E03E3E]"
          />
          <button
            type="submit"
            disabled={urlLoading || !urlInput.trim()}
            className="px-4 py-2 rounded-lg bg-[#E03E3E] text-white text-sm font-semibold hover:brightness-110 transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {urlLoading ? 'Importing...' : 'Add & Play'}
          </button>
        </form>
        {urlError && <p className="mt-2 text-xs text-[#E03E3E]">{urlError}</p>}
      </section>

      {/* Search Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">Search YouTube Music</h2>
            <p className="text-xs text-[#A0A4B0]">
              {apiConfigured
                ? 'YouTube Data API v3 is active.'
                : 'Add YOUTUBE_API_KEY in Settings > Secrets to enable live search.'}
            </p>
          </div>
          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#6C717F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search songs, artists, or live sessions"
                className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#16181D] border border-white/10 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E03E3E]"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="px-4 py-2 rounded-lg bg-white/10 text-[#F4F4F6] text-xs font-semibold hover:bg-white/16 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>
        </div>

        {searchError && (
          <div className="px-4 py-3 rounded-lg border border-white/10 bg-[#16181D] text-xs text-[#A0A4B0]">
            {searchError}
          </div>
        )}

        {results.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map((item) => {
              const track = mapToTrack(item);
              const href = safeExternalHref(item.externalUrl);
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-white/8 bg-[#16181D] overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-video bg-[#0E0F12]">
                    <TrackArtwork
                      src={item.coverUrl}
                      alt={item.title}
                      className="w-full h-full rounded-none"
                    />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F4F4F6] line-clamp-2">
                        {item.title}
                      </div>
                      <div className="text-xs text-[#A0A4B0] mt-1 truncate">{item.artist}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAddTrack(track, true)}
                        className="flex-1 px-3 py-1.5 rounded-md bg-[#E03E3E] text-white text-xs font-medium hover:brightness-110 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddTrack(track, false);
                          setAddedIds((prev) => new Set(prev).add(item.id));
                        }}
                        className="px-3 py-1.5 rounded-md border border-white/12 text-xs text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1 cursor-pointer"
                        title="Save to Library"
                      >
                        {addedIds.has(item.id) ? (
                          <Check className="w-3.5 h-3.5 text-[#1DB954]" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        Save
                      </button>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-md border border-white/12 text-[#A0A4B0] hover:text-[#F4F4F6]"
                          title="Open on YouTube"
                          aria-label="Open on YouTube"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-xs text-[#6C717F]">
        YouTube tracks play via YouTube&apos;s official embedded player. To stay compliant with YouTube Terms of Service, offline audio ripping is not performed — use the Save button to keep tracks in your WaveDesk playlists, export as M3U, or open on YouTube Music for official offline downloads.
      </p>
    </div>
  );
}
