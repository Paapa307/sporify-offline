import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  LogOut,
  Play,
  Plus,
  Radio,
  Search,
} from 'lucide-react';
import { SpotifyPlaylistSummary, SpotifyProfile, Track } from '../types/music';
import { formatTime, safeExternalHref } from '../lib/formatters';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';
import { TrackArtwork } from './TrackArtwork';

interface SpotifyViewProps {
  enabled: boolean;
  configured: boolean;
  connected: boolean;
  profile: SpotifyProfile | null;
  redirectUri: string;
  onStatusChanged: () => void;
  onAddTrack: (track: Track, playNow?: boolean) => void;
  onEnablePlugin: () => void;
}

interface RawSpotifyResult {
  id: string;
  spotifyId: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  previewUrl?: string;
  externalUrl: string;
  embedUrl: string;
  resourceType?: 'track' | 'album' | 'playlist' | 'artist';
}

export function SpotifyView({
  enabled,
  configured,
  connected,
  profile,
  redirectUri,
  onStatusChanged,
  onAddTrack,
  onEnablePlugin,
}: SpotifyViewProps) {
  const [linkInput, setLinkInput] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [results, setResults] = useState<RawSpotifyResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<SpotifyPlaylistSummary[]>([]);
  const [activeTab, setActiveTab] = useState<'search' | 'playlists' | 'liked'>('search');
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        onStatusChanged();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(event.data.error || 'Spotify authentication failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onStatusChanged]);

  useEffect(() => {
    if (!connected || !enabled) return;
    fetch('/api/spotify/playlists', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items?: SpotifyPlaylistSummary[] }) => setPlaylists(data.items ?? []))
      .catch(() => {});
  }, [connected, enabled]);

  const mapToTrack = (item: RawSpotifyResult): Track => ({
    id: item.id,
    spotifyId: item.spotifyId,
    spotifyType: item.resourceType || 'track',
    title: item.title,
    artist: item.artist,
    album: item.album,
    duration: item.duration || 0,
    coverUrl: item.coverUrl,
    source: 'spotify',
    addedAt: Date.now(),
    previewUrl: item.previewUrl,
    externalUrl: item.externalUrl,
    embedUrl: item.embedUrl,
    format: item.previewUrl ? 'PREVIEW' : 'EMBED',
  });

  const markAdded = (id: string) => {
    setAddedIds((prev) => new Set(prev).add(id));
  };

  const handleImportLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = linkInput.trim();
    if (!trimmed) return;
    setLinkError(null);
    setLinkLoading(true);
    try {
      const resp = await fetch(`/api/spotify/oembed?url=${encodeURIComponent(trimmed)}`);
      const data = (await resp.json()) as RawSpotifyResult & { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not resolve Spotify URL.');
      onAddTrack(mapToTrack(data), true);
      setLinkInput('');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to import Spotify link.');
    } finally {
      setLinkLoading(false);
    }
  };

  const handleConnect = async () => {
    setAuthError(null);
    setConnecting(true);
    try {
      const resp = await fetch('/api/auth/spotify/url', { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) throw new Error(data.error || 'Could not start Spotify OAuth.');
      const popup = window.open(data.url, 'oauth_popup', 'width=560,height=720');
      if (!popup) {
        setConnecting(false);
        setAuthError('Popups were blocked. Allow popups for this site and try again.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        onStatusChanged();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setAuthError(err instanceof Error ? err.message : 'Failed to connect Spotify.');
    }
  };

  const handleDisconnect = async () => {
    await fetch('/api/auth/spotify/logout', { method: 'POST', credentials: 'include' });
    setPlaylists([]);
    setResults([]);
    onStatusChanged();
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setSearchError(null);
    setSearching(true);
    setActiveTab('search');
    try {
      const resp = await fetch(`/api/spotify/search?q=${encodeURIComponent(q)}`, {
        credentials: 'include',
      });
      const data = (await resp.json()) as { items?: RawSpotifyResult[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Spotify search failed.');
      setResults(data.items ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search error.');
    } finally {
      setSearching(false);
    }
  };

  const handleLoadLiked = async () => {
    setActiveTab('liked');
    setSearching(true);
    setSearchError(null);
    try {
      const resp = await fetch('/api/spotify/saved-tracks', { credentials: 'include' });
      const data = (await resp.json()) as { items?: RawSpotifyResult[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not load liked songs.');
      setResults(data.items ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Error loading liked songs.');
    } finally {
      setSearching(false);
    }
  };

  const handleOpenPlaylist = async (playlistId: string) => {
    setActiveTab('search');
    setSearching(true);
    setSearchError(null);
    try {
      const resp = await fetch(`/api/spotify/playlists/${encodeURIComponent(playlistId)}/tracks`, {
        credentials: 'include',
      });
      const data = (await resp.json()) as { items?: RawSpotifyResult[]; error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not load playlist tracks.');
      setResults(data.items ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Error loading playlist.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyRedirect = () => {
    navigator.clipboard.writeText(redirectUri).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (!enabled) {
    return (
      <div className="py-16 px-6 rounded-xl border border-white/10 bg-[#16181D] text-center max-w-lg mx-auto mt-8">
        <Radio className="w-8 h-8 text-[#6C717F] mx-auto mb-3" />
        <h2 className="font-display text-xl font-semibold text-[#F4F4F6]">Spotify Plugin Disabled</h2>
        <p className="text-sm text-[#A0A4B0] mt-2">
          Enable the Spotify plugin to import tracks, albums, and playlists or connect your Spotify account.
        </p>
        <button
          type="button"
          onClick={onEnablePlugin}
          className="mt-5 px-4 py-2 rounded-lg bg-[#1DB954] text-[#0E0F12] text-sm font-semibold hover:brightness-110 transition cursor-pointer"
        >
          Enable Spotify Plugin
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/8">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#1DB954]">
            <Radio className="w-3.5 h-3.5" />
            <span>Spotify Plugin</span>
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">
            Spotify Bridge
          </h1>
          <p className="text-sm text-[#A0A4B0] mt-1">
            Paste any Spotify link to play instantly, or link your account to browse playlists and liked songs.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {connected ? (
            <>
              <div className="flex items-center gap-2.5 text-sm text-[#F4F4F6]">
                {profile?.avatarUrl && (
                  <TrackArtwork src={profile.avatarUrl} alt={profile.displayName} className="w-7 h-7 rounded-full" />
                )}
                <span>{profile?.displayName || 'Connected'}</span>
              </div>
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-3 py-1.5 rounded-lg border border-white/12 text-xs text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting || !configured}
              className="px-4 py-2 rounded-lg bg-[#1DB954] text-[#0E0F12] text-sm font-semibold hover:brightness-110 transition disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {connecting ? 'Connecting...' : 'Connect Spotify Account'}
            </button>
          )}
        </div>
      </div>

      {authError && (
        <div role="alert" className="px-4 py-3 rounded-lg border border-[#E03E3E]/40 bg-[#E03E3E]/10 text-xs text-[#F4F4F6]">
          {authError}
        </div>
      )}

      {/* Instant Link Importer (No API key required) */}
      <section className="rounded-xl border border-white/8 bg-[#16181D] p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-[#F4F4F6]">
          <Link2 className="w-4 h-4 text-[#1DB954]" />
          <span>Import Spotify Track, Album, or Playlist URL</span>
        </div>
        <p className="text-xs text-[#A0A4B0] mt-1">
          Works immediately without signing in. Uses Spotify&apos;s official oEmbed player.
        </p>
        <form onSubmit={handleImportLink} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="https://open.spotify.com/track/... or spotify:track:..."
            className="flex-1 px-3.5 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#1DB954]"
          />
          <button
            type="submit"
            disabled={linkLoading || !linkInput.trim()}
            className="px-4 py-2 rounded-lg bg-white/10 text-[#F4F4F6] text-sm font-medium hover:bg-white/16 transition disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            {linkLoading ? 'Importing...' : 'Add & Play'}
          </button>
        </form>
        {linkError && <p className="mt-2 text-xs text-[#E03E3E]">{linkError}</p>}
      </section>

      {/* Account Connected Workspace OR Setup Guide */}
      {connected ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#16181D] rounded-lg border border-white/8 w-fit">
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  activeTab === 'search' ? 'bg-white/12 text-[#F4F4F6]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
                }`}
              >
                Catalog Search
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('playlists')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  activeTab === 'playlists' ? 'bg-white/12 text-[#F4F4F6]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
                }`}
              >
                Your Playlists ({playlists.length})
              </button>
              <button
                type="button"
                onClick={handleLoadLiked}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  activeTab === 'liked' ? 'bg-white/12 text-[#F4F4F6]' : 'text-[#A0A4B0] hover:text-[#F4F4F6]'
                }`}
              >
                Liked Songs
              </button>
            </div>

            <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#6C717F] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search Spotify songs or artists"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#16181D] border border-white/10 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-3.5 py-1.5 rounded-lg bg-[#1DB954] text-[#0E0F12] text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap"
              >
                Search
              </button>
            </form>
          </div>

          {searchError && <p className="text-xs text-[#E03E3E]">{searchError}</p>}

          {activeTab === 'playlists' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleOpenPlaylist(pl.id)}
                  className="flex items-center gap-3.5 p-3 rounded-lg border border-white/8 bg-[#16181D] hover:bg-[#1D2027] text-left transition-colors cursor-pointer"
                >
                  <TrackArtwork src={pl.coverUrl} alt={pl.name} className="w-14 h-14 rounded-md" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F4F4F6] truncate">{pl.name}</div>
                    <div className="text-xs text-[#A0A4B0] mt-0.5 truncate">
                      {pl.owner} · <span className="font-mono-tabular">{pl.totalTracks}</span> tracks
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : searching ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-[#16181D] animate-pulse" />
              ))}
            </div>
          ) : results.length > 0 ? (
            <div className="divide-y divide-white/[0.06] border-t border-white/8">
              {results.map((item) => {
                const track = mapToTrack(item);
                const href = safeExternalHref(item.externalUrl);
                return (
                  <div
                    key={item.id}
                    className="py-2.5 px-2 flex items-center justify-between gap-4 hover:bg-white/[0.03] rounded-md transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <TrackArtwork src={item.coverUrl} alt={item.title} className="w-10 h-10 rounded" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F4F4F6] truncate">{item.title}</div>
                        <div className="text-xs text-[#A0A4B0] truncate">
                          {item.artist} · {item.album}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-xs text-[#6C717F] hidden sm:inline">
                        {formatTime(item.duration)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAddTrack(track, true)}
                        className="p-2 rounded-md bg-[#1DB954]/15 text-[#1DB954] hover:bg-[#1DB954] hover:text-[#0E0F12] transition-colors cursor-pointer"
                        title="Play in WaveDesk"
                        aria-label={`Play ${item.title}`}
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAddTrack(track, false);
                          markAdded(item.id);
                        }}
                        className="p-2 rounded-md bg-white/8 text-[#F4F4F6] hover:bg-white/14 transition-colors cursor-pointer"
                        title="Save to library"
                        aria-label={`Save ${item.title}`}
                      >
                        {addedIds.has(item.id) ? (
                          <Check className="w-3.5 h-3.5 text-[#1DB954]" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-md text-[#6C717F] hover:text-[#F4F4F6]"
                          aria-label="Open on Spotify"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#6C717F] py-6">
              Search the Spotify catalog or pick one of your playlists above.
            </p>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-white/8 bg-[#16181D] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#F4F4F6]">
            Full Account Sync Setup
          </h2>
          <p className="text-xs text-[#A0A4B0] leading-relaxed">
            {configured
              ? 'Spotify OAuth credentials are configured on the server. Click "Connect Spotify Account" above to sign in.'
              : 'To search the full Spotify catalog and import your playlists automatically, create an app in the Spotify Developer Dashboard, add the Redirect URI below, and set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Settings > Secrets.'}
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate px-3 py-2 rounded-md bg-[#0E0F12] border border-white/10 font-mono text-xs text-[#F4F4F6]">
              {redirectUri}
            </code>
            <button
              type="button"
              onClick={handleCopyRedirect}
              className="px-3 py-2 rounded-md border border-white/12 text-xs text-[#F4F4F6] hover:bg-white/6 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#1DB954]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy URI'}
            </button>
          </div>
          <p className="text-[11px] text-[#6C717F]">
            Spotify playback inside WaveDesk uses official Spotify embeds and 30-second audio previews where provided by Spotify.
          </p>
        </section>
      )}
    </div>
  );
}
