import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Search, Upload } from 'lucide-react';
import {
  ActiveView,
  CustomPlugin,
  DownloadRecord,
  EQ_BANDS,
  EQ_PRESETS,
  Playlist,
  PluginState,
  RepeatMode,
  SpotifyProfile,
  Track,
} from './types/music';
import { DEFAULT_COVER_URL, STARTER_TRACKS } from './data/starterTracks';
import { audioEngine } from './lib/audioEngine';
import { renderStarterTrackWav } from './lib/audioSynth';
import {
  deleteAudioBlob,
  getAudioBlob,
  saveAudioBlob,
  triggerBrowserDownload,
} from './lib/idbStorage';
import { buildM3uContent, sanitizeFilename } from './lib/formatters';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { Sidebar } from './components/Sidebar';
import { LibraryView } from './components/LibraryView';
import { DiscoverView } from './components/DiscoverView';
import { SpotifyView } from './components/SpotifyView';
import { YouTubeView } from './components/YouTubeView';
import { DownloadsView } from './components/DownloadsView';
import { PluginsView } from './components/PluginsView';
import { QueueView } from './components/QueueView';
import { TransportBar } from './components/TransportBar';
import { EqualizerModal } from './components/EqualizerModal';
import { ExternalPlayerPanel } from './components/ExternalPlayerPanel';
import { PWAInstallButton } from './components/PWAInstallButton';

const STORAGE_KEYS = {
  tracks: 'wavedesk_tracks_v1',
  playlists: 'wavedesk_playlists_v1',
  downloads: 'wavedesk_downloads_v1',
  plugins: 'wavedesk_plugins_v1',
  customPlugins: 'wavedesk_custom_plugins_v1',
  eq: 'wavedesk_eq_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [tracks, setTracks] = useState<Track[]>(() =>
    loadJson<Track[]>(STORAGE_KEYS.tracks, STARTER_TRACKS),
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadJson<Playlist[]>(STORAGE_KEYS.playlists, []),
  );
  const [downloads, setDownloads] = useState<DownloadRecord[]>(() =>
    loadJson<DownloadRecord[]>(STORAGE_KEYS.downloads, []),
  );
  const [plugins, setPlugins] = useState<PluginState>(() => ({
    localEngine: true,
    spotify: true,
    youtube: true,
    archive: true,
    audius: true,
    equalizer: true,
    visualizer: true,
    ...loadJson<Partial<PluginState>>(STORAGE_KEYS.plugins, {}),
  }));
  const [customPlugins, setCustomPlugins] = useState<CustomPlugin[]>(() =>
    loadJson<CustomPlugin[]>(STORAGE_KEYS.customPlugins, []),
  );
  const [offlineOnly, setOfflineOnly] = useState(false);
  const isOnline = useOnlineStatus();

  const initialEq = loadJson<{ gains: number[]; preamp: number; preset: string }>(STORAGE_KEYS.eq, {
    gains: EQ_BANDS.map(() => 0),
    preamp: 0,
    preset: 'Flat',
  });
  const [eqGains, setEqGains] = useState<number[]>(initialEq.gains);
  const [preampDb, setPreampDb] = useState<number>(initialEq.preamp);
  const [activeEqPreset, setActiveEqPreset] = useState<string>(initialEq.preset);
  const [eqModalOpen, setEqModalOpen] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>('library');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Playback state
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [externalEmbedDismissedId, setExternalEmbedDismissedId] = useState<string | null>(null);

  // Plugin connection status
  const [spotifyConfigured, setSpotifyConfigured] = useState(false);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(null);
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [redirectUri, setRedirectUri] = useState(() => `${window.location.origin}/auth/callback`);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Persist user state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tracks, JSON.stringify(tracks));
    } catch {
      // Ignore quota errors
    }
  }, [tracks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(playlists));
    } catch {
      // Ignore
    }
  }, [playlists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.downloads, JSON.stringify(downloads.slice(0, 50)));
    } catch {
      // Ignore
    }
  }, [downloads]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.plugins, JSON.stringify(plugins));
    } catch {
      // Ignore
    }
  }, [plugins]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customPlugins, JSON.stringify(customPlugins));
    } catch {
      // Ignore
    }
  }, [customPlugins]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.eq,
        JSON.stringify({ gains: eqGains, preamp: preampDb, preset: activeEqPreset }),
      );
    } catch {
      // Ignore
    }
  }, [eqGains, preampDb, activeEqPreset]);

  // Sync EQ & volume to Web Audio engine
  useEffect(() => {
    audioEngine.setEqEnabled(plugins.equalizer);
  }, [plugins.equalizer]);

  useEffect(() => {
    audioEngine.setEqGains(eqGains);
  }, [eqGains]);

  useEffect(() => {
    audioEngine.setPreampDb(preampDb);
  }, [preampDb]);

  useEffect(() => {
    audioEngine.setVolume(muted ? 0 : volume);
  }, [volume, muted]);

  // Load server plugin & Spotify OAuth status
  const refreshPluginStatus = useCallback(async () => {
    try {
      const [plugRes, spotRes] = await Promise.all([
        fetch('/api/plugins/status'),
        fetch('/api/auth/spotify/status', { credentials: 'include' }),
      ]);
      if (plugRes.ok) {
        const p = (await plugRes.json()) as {
          spotifyConfigured: boolean;
          youtubeApiConfigured: boolean;
          redirectUri: string;
        };
        setSpotifyConfigured(p.spotifyConfigured);
        setYoutubeApiConfigured(p.youtubeApiConfigured);
        if (p.redirectUri) setRedirectUri(p.redirectUri);
      }
      if (spotRes.ok) {
        const s = (await spotRes.json()) as {
          configured: boolean;
          connected: boolean;
          profile: SpotifyProfile | null;
        };
        setSpotifyConfigured(s.configured);
        setSpotifyConnected(s.connected);
        setSpotifyProfile(s.profile);
      }
    } catch {
      // Non-blocking on initial boot
    }
  }, []);

  useEffect(() => {
    refreshPluginStatus();
  }, [refreshPluginStatus]);

  // Core playback launcher
  const playTrack = useCallback(
    async (track: Track, listContext?: Track[]) => {
      if (listContext && listContext.length > 0) {
        setQueue(listContext);
      } else if (!queue.some((q) => q.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      setExternalEmbedDismissedId(null);

      // External embed playback (YouTube or Spotify without direct preview URL)
      if (track.source === 'youtube' || (track.source === 'spotify' && !track.previewUrl)) {
        audioEngine.pause();
        setCurrentTrack(track);
        setIsPlaying(true);
        setCurrentTime(0);
        setDuration(track.duration || 0);
        return;
      }

      // Toggle if clicking currently active HTML5 track
      if (currentTrack?.id === track.id) {
        if (isPlaying) {
          audioEngine.pause();
          setIsPlaying(false);
        } else {
          try {
            await audioEngine.play();
            setIsPlaying(true);
          } catch {
            showToast('Click play again to start audio output.');
          }
        }
        return;
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);

      try {
        if (track.source === 'starter' && track.starterPreset) {
          const blob = await renderStarterTrackWav(track.starterPreset);
          audioEngine.loadSource(blob);
          await audioEngine.play();
          setIsPlaying(true);
        } else if (track.hasLocalBlob) {
          const blob = await getAudioBlob(track.id);
          if (!blob) {
            showToast('Audio file is no longer cached in this browser.');
            setIsPlaying(false);
            return;
          }
          audioEngine.loadSource(blob);
          await audioEngine.play();
          setIsPlaying(true);
        } else if (track.previewUrl) {
          audioEngine.loadSource(track.previewUrl);
          await audioEngine.play();
          setIsPlaying(true);
        } else if (track.directUrl) {
          audioEngine.loadSource(track.directUrl);
          await audioEngine.play();
          setIsPlaying(true);
        }
      } catch (err) {
        console.error('Playback error:', err);
        setIsPlaying(false);
        showToast('Could not play this audio source.');
      }
    },
    [currentTrack, isPlaying, queue, showToast],
  );

  const handleNext = useCallback(() => {
    const pool = queue.length > 0 ? queue : tracks;
    if (pool.length === 0) return;
    if (shuffle && pool.length > 1) {
      const others = pool.filter((t) => t.id !== currentTrack?.id);
      const pick = others[Math.floor(Math.random() * others.length)];
      playTrack(pick);
      return;
    }
    const idx = pool.findIndex((t) => t.id === currentTrack?.id);
    const nextIdx = idx >= 0 ? (idx + 1) % pool.length : 0;
    if (nextIdx === 0 && repeat === 'off' && idx >= 0) {
      setIsPlaying(false);
      return;
    }
    playTrack(pool[nextIdx]);
  }, [queue, tracks, shuffle, currentTrack, repeat, playTrack]);

  const handlePrev = useCallback(() => {
    if (currentTime > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const pool = queue.length > 0 ? queue : tracks;
    if (pool.length === 0) return;
    const idx = pool.findIndex((t) => t.id === currentTrack?.id);
    const prevIdx = idx > 0 ? idx - 1 : pool.length - 1;
    playTrack(pool[prevIdx]);
  }, [currentTime, queue, tracks, currentTrack, playTrack]);

  // Attach HTMLAudioElement listeners
  useEffect(() => {
    const el = audioEngine.getAudioElement();
    const onTime = () => setCurrentTime(el.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
        if (currentTrack && currentTrack.duration === 0) {
          setTracks((prev) =>
            prev.map((t) => (t.id === currentTrack.id ? { ...t, duration: el.duration } : t)),
          );
        }
      }
    };
    const onEnded = () => {
      if (repeat === 'one') {
        audioEngine.seek(0);
        audioEngine.play().catch(() => {});
      } else {
        handleNext();
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      if (currentTrack?.source !== 'youtube' && !(currentTrack?.source === 'spotify' && !currentTrack.previewUrl)) {
        setIsPlaying(false);
      }
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnded);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, [currentTrack, repeat, handleNext]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (isInput) return;
      if (e.code === 'Space' && currentTrack) {
        e.preventDefault();
        playTrack(currentTrack);
      } else if (e.key === 'ArrowRight' && currentTrack) {
        audioEngine.seek(currentTime + 5);
      } else if (e.key === 'ArrowLeft' && currentTrack) {
        audioEngine.seek(currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentTrack, currentTime, playTrack]);

  // Import local audio files from PC into IndexedDB
  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const audioFiles = Array.from(files).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|flac|ogg|m4a|aac|webm)$/i.test(f.name),
      );
      if (audioFiles.length === 0) {
        showToast('Select valid audio files (MP3, WAV, FLAC, OGG, M4A, AAC).');
        return;
      }
      const added: Track[] = [];
      for (const file of audioFiles) {
        const id = `local:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await saveAudioBlob(id, file);
        const ext = file.name.split('.').pop()?.toUpperCase() || 'AUDIO';
        const baseName = file.name.replace(/\.[^.]+$/, '');
        const dashSplit = baseName.split(' - ');
        const artist = dashSplit.length > 1 ? dashSplit[0].trim() : 'Local Artist';
        const title = dashSplit.length > 1 ? dashSplit.slice(1).join(' - ').trim() : baseName;
        added.push({
          id,
          title,
          artist,
          album: 'Imported Files',
          duration: 0,
          coverUrl: DEFAULT_COVER_URL,
          source: 'local',
          format: ext,
          fileSize: file.size,
          hasLocalBlob: true,
          addedAt: Date.now(),
        });
      }
      setTracks((prev) => [...added, ...prev]);
      showToast(`Imported ${added.length} audio ${added.length === 1 ? 'file' : 'files'}.`);
    },
    [showToast],
  );

  // Add track from Spotify / YouTube plugins
  const handleAddPluginTrack = useCallback(
    (track: Track, playNow = false) => {
      setTracks((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [track, ...prev];
      });
      if (playNow) {
        playTrack(track);
      } else {
        showToast(`Saved "${track.title}" to Library.`);
      }
    },
    [playTrack, showToast],
  );

  // Download track handler (real audio files for starter/local/url; metadata/M3U export for embeds)
  const handleDownloadTrack = useCallback(
    async (track: Track) => {
      const dlId = `dl:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const safeName = sanitizeFilename(`${track.artist} - ${track.title}`);

      if (track.source === 'starter' && track.starterPreset) {
        const record: DownloadRecord = {
          id: dlId,
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          source: 'starter',
          format: 'WAV',
          progress: 25,
          status: 'downloading',
          timestamp: Date.now(),
        };
        setDownloads((prev) => [record, ...prev]);
        try {
          const blob = await renderStarterTrackWav(track.starterPreset);
          triggerBrowserDownload(blob, `${safeName}.wav`);
          setDownloads((prev) =>
            prev.map((d) =>
              d.id === dlId
                ? {
                    ...d,
                    status: 'completed',
                    progress: 100,
                    bytesLoaded: blob.size,
                    bytesTotal: blob.size,
                  }
                : d,
            ),
          );
          showToast(`Downloaded "${track.title}.wav"`);
        } catch (err) {
          setDownloads((prev) =>
            prev.map((d) =>
              d.id === dlId
                ? { ...d, status: 'failed', error: err instanceof Error ? err.message : 'Export failed' }
                : d,
            ),
          );
        }
        return;
      }

      if (track.hasLocalBlob) {
        const blob = await getAudioBlob(track.id);
        if (!blob) {
          showToast('Local file is no longer available in browser storage.');
          return;
        }
        const ext = (track.format || 'mp3').toLowerCase();
        triggerBrowserDownload(blob, `${safeName}.${ext}`);
        setDownloads((prev) => [
          {
            id: dlId,
            trackId: track.id,
            title: track.title,
            artist: track.artist,
            source: track.source,
            format: track.format || ext.toUpperCase(),
            progress: 100,
            status: 'completed',
            bytesLoaded: blob.size,
            bytesTotal: blob.size,
            timestamp: Date.now(),
          },
          ...prev,
        ]);
        showToast(`Saved "${track.title}.${ext}"`);
        return;
      }

      // Direct remote audio tracks (Archive.org / Audius / URL) download real audio bytes via proxy
      if (track.directUrl) {
        const dlRecord: DownloadRecord = {
          id: dlId,
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          source: track.source,
          format: track.format || 'MP3',
          progress: 10,
          status: 'downloading',
          timestamp: Date.now(),
        };
        setDownloads((prev) => [dlRecord, ...prev]);
        try {
          const extGuess = (track.format || 'mp3').toLowerCase();
          const proxyUrl = `/api/download/proxy?url=${encodeURIComponent(
            track.directUrl,
          )}&filename=${encodeURIComponent(`${safeName}.${extGuess}`)}`;
          const resp = await fetch(proxyUrl);
          if (!resp.ok) {
            const errData = (await resp.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Download failed.');
          }
          const totalBytes = Number(resp.headers.get('content-length') || 0);
          const contentType = resp.headers.get('content-type') || 'audio/mpeg';
          const reader = resp.body?.getReader();
          if (!reader) throw new Error('Stream unavailable.');
          const chunks: BlobPart[] = [];
          let loaded = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              loaded += value.byteLength;
              const pct = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 55;
              setDownloads((prev) =>
                prev.map((d) =>
                  d.id === dlId
                    ? { ...d, progress: pct, bytesLoaded: loaded, bytesTotal: totalBytes || undefined }
                    : d,
                ),
              );
            }
          }
          const blob = new Blob(chunks, { type: contentType });
          const ext = contentType.includes('ogg')
            ? 'ogg'
            : contentType.includes('flac')
              ? 'flac'
              : contentType.includes('wav')
                ? 'wav'
                : extGuess;
          await saveAudioBlob(track.id, blob);
          setTracks((prev) => {
            const exists = prev.some((t) => t.id === track.id);
            const updated: Track = {
              ...track,
              hasLocalBlob: true,
              fileSize: blob.size,
              format: ext.toUpperCase(),
            };
            return exists
              ? prev.map((t) => (t.id === track.id ? updated : t))
              : [updated, ...prev];
          });
          triggerBrowserDownload(blob, `${safeName}.${ext}`);
          setDownloads((prev) =>
            prev.map((d) =>
              d.id === dlId
                ? {
                    ...d,
                    format: ext.toUpperCase(),
                    status: 'completed',
                    progress: 100,
                    bytesLoaded: blob.size,
                    bytesTotal: blob.size,
                  }
                : d,
            ),
          );
          showToast(`Saved "${track.title}.${ext}" offline & to PC.`);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Download failed.';
          setDownloads((prev) =>
            prev.map((d) => (d.id === dlId ? { ...d, status: 'failed', error: message } : d)),
          );
          showToast(message);
        }
        return;
      }

      // YouTube / Spotify stream entries export an M3U playlist shortcut honestly
      const m3u = buildM3uContent(track.title, [track]);
      const blob = new Blob([m3u], { type: 'audio/x-mpegurl' });
      triggerBrowserDownload(blob, `${safeName}.m3u`);
      setDownloads((prev) => [
        {
          id: dlId,
          trackId: track.id,
          title: `${track.title} (Shortcut)`,
          artist: track.artist,
          source: track.source,
          format: 'M3U',
          progress: 100,
          status: 'completed',
          bytesLoaded: blob.size,
          bytesTotal: blob.size,
          timestamp: Date.now(),
        },
        ...prev,
      ]);
      showToast('Exported M3U shortcut. Use the source link for official offline downloads.');
    },
    [showToast],
  );

  // Real streaming direct audio URL downloader via validated server proxy
  const handleDownloadFromUrl = useCallback(
    async (rawUrl: string, customTitle?: string) => {
      const dlId = `dl:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const urlPath = rawUrl.split('?')[0];
      const guessedFile = urlPath.split('/').pop() || 'audio-track.mp3';
      const guessedExt = (guessedFile.split('.').pop() || 'mp3').toUpperCase().slice(0, 5);
      const displayTitle =
        customTitle || guessedFile.replace(/\.[^.]+$/, '') || 'Downloaded Audio';

      setDownloads((prev) => [
        {
          id: dlId,
          title: displayTitle,
          artist: 'Direct Download',
          source: 'url',
          format: guessedExt,
          progress: 0,
          status: 'downloading',
          timestamp: Date.now(),
        },
        ...prev,
      ]);

      try {
        const proxyUrl = `/api/download/proxy?url=${encodeURIComponent(rawUrl)}&filename=${encodeURIComponent(
          `${sanitizeFilename(displayTitle)}.${guessedExt.toLowerCase()}`,
        )}`;
        const resp = await fetch(proxyUrl);
        if (!resp.ok) {
          const errData = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || `Download failed (${resp.status}).`);
        }

        const totalBytes = Number(resp.headers.get('content-length') || 0);
        const contentType = resp.headers.get('content-type') || 'audio/mpeg';
        const reader = resp.body?.getReader();
        if (!reader) throw new Error('Streaming response unavailable.');

        const chunks: BlobPart[] = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            loaded += value.byteLength;
            const pct = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 50;
            setDownloads((prev) =>
              prev.map((d) =>
                d.id === dlId
                  ? { ...d, progress: pct, bytesLoaded: loaded, bytesTotal: totalBytes || undefined }
                  : d,
              ),
            );
          }
        }

        const blob = new Blob(chunks, { type: contentType });
        const ext = contentType.includes('wav')
          ? 'wav'
          : contentType.includes('ogg')
            ? 'ogg'
            : contentType.includes('flac')
              ? 'flac'
              : contentType.includes('mp4') || contentType.includes('m4a')
                ? 'm4a'
                : guessedExt.toLowerCase();
        const filename = `${sanitizeFilename(displayTitle)}.${ext}`;

        // Save into IndexedDB library and trigger PC file download
        const trackId = `url:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        await saveAudioBlob(trackId, blob);
        const newTrack: Track = {
          id: trackId,
          title: displayTitle,
          artist: 'Downloaded Audio',
          album: 'Downloads',
          duration: 0,
          coverUrl: DEFAULT_COVER_URL,
          source: 'url',
          format: ext.toUpperCase(),
          fileSize: blob.size,
          hasLocalBlob: true,
          addedAt: Date.now(),
        };
        setTracks((prev) => [newTrack, ...prev]);
        triggerBrowserDownload(blob, filename);

        setDownloads((prev) =>
          prev.map((d) =>
            d.id === dlId
              ? {
                  ...d,
                  trackId,
                  format: ext.toUpperCase(),
                  status: 'completed',
                  progress: 100,
                  bytesLoaded: blob.size,
                  bytesTotal: blob.size,
                }
              : d,
          ),
        );
        showToast(`Downloaded "${filename}" and added to Library.`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Download failed.';
        setDownloads((prev) =>
          prev.map((d) => (d.id === dlId ? { ...d, status: 'failed', error: message } : d)),
        );
        throw err;
      }
    },
    [showToast],
  );

  const handleExportM3u = useCallback(
    (name: string, list: Track[]) => {
      const m3u = buildM3uContent(name, list);
      const blob = new Blob([m3u], { type: 'audio/x-mpegurl' });
      triggerBrowserDownload(blob, `${sanitizeFilename(name)}.m3u`);
      showToast(`Exported "${name}.m3u"`);
    },
    [showToast],
  );

  const handleCreatePlaylist = (name: string) => {
    const newPl: Playlist = {
      id: `${Date.now()}`,
      name,
      description: '',
      trackIds: [],
      createdAt: Date.now(),
    };
    setPlaylists((prev) => [...prev, newPl]);
    setActiveView(`playlist:${newPl.id}`);
    showToast(`Created playlist "${name}".`);
  };

  const handleDeletePlaylist = (id: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== id));
    if (activeView === `playlist:${id}`) setActiveView('library');
  };

  const handleAddToPlaylist = (playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId && !pl.trackIds.includes(trackId)
          ? { ...pl, trackIds: [...pl.trackIds, trackId] }
          : pl,
      ),
    );
    const target = playlists.find((p) => p.id === playlistId);
    showToast(`Added to ${target?.name || 'playlist'}.`);
  };

  const activePlaylist = useMemo(() => {
    if (!activeView.startsWith('playlist:')) return null;
    const id = activeView.slice('playlist:'.length);
    return playlists.find((p) => p.id === id) ?? null;
  }, [activeView, playlists]);

  const activePlaylistTracks = useMemo(() => {
    if (!activePlaylist) return [];
    return activePlaylist.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
  }, [activePlaylist, tracks]);

  const handleRemoveTrack = (trackId: string) => {
    if (activePlaylist) {
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === activePlaylist.id
            ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId) }
            : p,
        ),
      );
      return;
    }
    const target = tracks.find((t) => t.id === trackId);
    if (target?.hasLocalBlob) {
      deleteAudioBlob(trackId).catch(() => {});
    }
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
    setPlaylists((prev) =>
      prev.map((p) => ({ ...p, trackIds: p.trackIds.filter((id) => id !== trackId) })),
    );
    if (currentTrack?.id === trackId) {
      audioEngine.pause();
      setCurrentTrack(null);
      setIsPlaying(false);
    }
  };

  const handleToggleFavorite = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, favorite: !t.favorite } : t)),
    );
    setCurrentTrack((prev) =>
      prev && prev.id === trackId ? { ...prev, favorite: !prev.favorite } : prev,
    );
  };

  const handleTogglePlugin = (key: keyof PluginState) => {
    setPlugins((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddCustomPlugin = (plugin: Omit<CustomPlugin, 'id' | 'addedAt' | 'enabled'>) => {
    const newPlugin: CustomPlugin = {
      ...plugin,
      id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      enabled: true,
      addedAt: Date.now(),
    };
    setCustomPlugins((prev) => [...prev, newPlugin]);
    showToast(`Installed plugin "${plugin.name}".`);
  };

  const handleToggleCustomPlugin = (id: string) => {
    setCustomPlugins((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)),
    );
  };

  const handleRemoveCustomPlugin = (id: string) => {
    setCustomPlugins((prev) => prev.filter((p) => p.id !== id));
  };

  const isOfflineModeActive = offlineOnly || !isOnline;
  const offlineTracks = useMemo(
    () => tracks.filter((t) => t.source === 'starter' || t.hasLocalBlob),
    [tracks],
  );
  const displayedLibraryTracks = activePlaylist
    ? activePlaylistTracks
    : isOfflineModeActive
      ? offlineTracks
      : tracks;

  const downloadsActiveCount = downloads.filter((d) => d.status === 'downloading').length;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0E0F12] text-[#F4F4F6]">
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          playlists={playlists}
          onCreatePlaylist={handleCreatePlaylist}
          onDeletePlaylist={handleDeletePlaylist}
          plugins={plugins}
          spotifyConnected={spotifyConnected}
          downloadsActiveCount={downloadsActiveCount}
          queueCount={queue.length}
          libraryCount={isOfflineModeActive ? offlineTracks.length : tracks.length}
          offlineOnly={offlineOnly}
          onToggleOfflineOnly={() => setOfflineOnly((v) => !v)}
          isOnline={isOnline}
          isOpenMobile={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Top Bar */}
          <header className="h-14 shrink-0 border-b border-white/8 bg-[#0E0F12] px-4 lg:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6]"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="relative flex-1 min-w-[180px] w-64 md:w-80">
                <Search className="w-4 h-4 text-[#6C717F] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (activeView !== 'library' && !activeView.startsWith('playlist:')) {
                      setActiveView('library');
                    }
                  }}
                  placeholder="Search library (Ctrl+K)"
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#16181D] border border-white/10 text-sm text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <PWAInstallButton />
              <label className="px-3.5 py-1.5 rounded-lg bg-[#16181D] border border-white/12 text-xs font-medium text-[#F4F4F6] hover:bg-white/8 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5 text-[#E5A93C]" />
                <span>Import Audio</span>
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) handleImportFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="flex-1 overflow-y-auto px-4 lg:px-8 py-6">
            <div className="max-w-6xl mx-auto pb-8">
              {isOfflineModeActive && (
                <div className="mb-5 px-4 py-2.5 rounded-lg border border-[#E5A93C]/30 bg-[#E5A93C]/10 text-xs text-[#F4F4F6] flex items-center justify-between gap-3">
                  <span>
                    {!isOnline
                      ? 'You are offline — showing your cached local files, studio WAVs, and saved downloads.'
                      : 'Offline Mode is on — showing only tracks stored locally on this PC.'}
                  </span>
                  {isOnline && (
                    <button
                      type="button"
                      onClick={() => setOfflineOnly(false)}
                      className="text-[#E5A93C] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Show all
                    </button>
                  )}
                </div>
              )}

              {(activeView === 'library' || activePlaylist) && (
                <LibraryView
                  tracks={displayedLibraryTracks}
                  currentTrackId={currentTrack?.id ?? null}
                  isPlaying={isPlaying}
                  searchQuery={searchQuery}
                  activePlaylist={activePlaylist}
                  playlists={playlists}
                  onPlayTrack={playTrack}
                  onAddToQueue={(t) => {
                    setQueue((prev) => [...prev, t]);
                    showToast(`Added "${t.title}" to queue.`);
                  }}
                  onToggleFavorite={handleToggleFavorite}
                  onDownloadTrack={handleDownloadTrack}
                  onRemoveTrack={handleRemoveTrack}
                  onImportFiles={handleImportFiles}
                  onAddToPlaylist={handleAddToPlaylist}
                  onExportM3u={handleExportM3u}
                />
              )}

              {activeView === 'discover' && (
                <DiscoverView
                  archiveEnabled={plugins.archive}
                  audiusEnabled={plugins.audius}
                  customPlugins={customPlugins}
                  isOnline={isOnline}
                  offlineOnly={offlineOnly}
                  onAddTrack={handleAddPluginTrack}
                  onSaveTrackOffline={handleDownloadTrack}
                  onOpenPlugins={() => setActiveView('plugins')}
                />
              )}

              {activeView === 'spotify' && (
                <SpotifyView
                  enabled={plugins.spotify}
                  configured={spotifyConfigured}
                  connected={spotifyConnected}
                  profile={spotifyProfile}
                  redirectUri={redirectUri}
                  onStatusChanged={refreshPluginStatus}
                  onAddTrack={handleAddPluginTrack}
                  onEnablePlugin={() => setPlugins((p) => ({ ...p, spotify: true }))}
                />
              )}

              {activeView === 'youtube' && (
                <YouTubeView
                  enabled={plugins.youtube}
                  apiConfigured={youtubeApiConfigured}
                  onAddTrack={handleAddPluginTrack}
                  onEnablePlugin={() => setPlugins((p) => ({ ...p, youtube: true }))}
                />
              )}

              {activeView === 'downloads' && (
                <DownloadsView
                  downloads={downloads}
                  tracks={tracks}
                  onDownloadFromUrl={handleDownloadFromUrl}
                  onDownloadTrack={handleDownloadTrack}
                  onExportLibraryM3u={() => handleExportM3u('WaveDesk Library', tracks)}
                  onClearHistory={() => setDownloads([])}
                />
              )}

              {activeView === 'plugins' && (
                <PluginsView
                  plugins={plugins}
                  customPlugins={customPlugins}
                  spotifyConfigured={spotifyConfigured}
                  spotifyConnected={spotifyConnected}
                  youtubeApiConfigured={youtubeApiConfigured}
                  onTogglePlugin={handleTogglePlugin}
                  onAddCustomPlugin={handleAddCustomPlugin}
                  onToggleCustomPlugin={handleToggleCustomPlugin}
                  onRemoveCustomPlugin={handleRemoveCustomPlugin}
                  onNavigate={setActiveView}
                  onOpenEq={() => setEqModalOpen(true)}
                />
              )}

              {activeView === 'queue' && (
                <QueueView
                  queue={queue}
                  currentTrackId={currentTrack?.id ?? null}
                  onPlayTrack={(t) => playTrack(t)}
                  onMoveItem={(index, dir) => {
                    setQueue((prev) => {
                      const nextIdx = index + dir;
                      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
                      const copy = [...prev];
                      [copy[index], copy[nextIdx]] = [copy[nextIdx], copy[index]];
                      return copy;
                    });
                  }}
                  onRemoveItem={(index) =>
                    setQueue((prev) => prev.filter((_, i) => i !== index))
                  }
                  onClearQueue={() => setQueue([])}
                  onShuffleQueue={() =>
                    setQueue((prev) => {
                      const copy = [...prev];
                      for (let i = copy.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        [copy[i], copy[j]] = [copy[j], copy[i]];
                      }
                      return copy;
                    })
                  }
                />
              )}
            </div>
          </main>

          {/* Docked Official YouTube / Spotify Embed Player */}
          {currentTrack && externalEmbedDismissedId !== currentTrack.id && (
            <ExternalPlayerPanel
              track={currentTrack}
              onClose={() => {
                setExternalEmbedDismissedId(currentTrack.id);
                setIsPlaying(false);
              }}
            />
          )}
        </div>
      </div>

      {/* Bottom Persistent Transport Bar */}
      <TransportBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        visualizerEnabled={plugins.visualizer}
        eqEnabled={plugins.equalizer}
        onTogglePlay={() => {
          if (currentTrack) playTrack(currentTrack);
        }}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(sec) => {
          audioEngine.seek(sec);
          setCurrentTime(sec);
        }}
        onChangeVolume={(val) => {
          setVolume(val);
          if (val > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={() =>
          setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
        }
        onToggleFavorite={handleToggleFavorite}
        onOpenEq={() => setEqModalOpen(true)}
        onOpenQueue={() => setActiveView(activeView === 'queue' ? 'library' : 'queue')}
        onDownloadCurrent={handleDownloadTrack}
      />

      {/* 10-Band Studio EQ Modal */}
      <EqualizerModal
        open={eqModalOpen}
        onClose={() => setEqModalOpen(false)}
        enabled={plugins.equalizer}
        onToggleEnabled={(next) => setPlugins((p) => ({ ...p, equalizer: next }))}
        gains={eqGains}
        onChangeGains={(next) => {
          setEqGains(next);
          setActiveEqPreset('Custom');
        }}
        preampDb={preampDb}
        onChangePreamp={setPreampDb}
        activePreset={activeEqPreset}
        onSelectPreset={(name) => {
          setActiveEqPreset(name);
          const preset = EQ_PRESETS[name];
          if (preset) setEqGains([...preset]);
        }}
        isPlaying={isPlaying}
      />

      {/* Transient Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 right-6 z-50 px-4 py-2.5 rounded-lg bg-[#1D2027] border border-white/12 text-xs text-[#F4F4F6] shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
