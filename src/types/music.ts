export type TrackSource = 'local' | 'starter' | 'spotify' | 'youtube' | 'archive' | 'audius' | 'url';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds (0 if unknown until loaded)
  coverUrl: string;
  source: TrackSource;
  addedAt: number;
  favorite?: boolean;
  // Format/technical metadata
  format?: string;
  sampleRate?: number;
  bitrate?: string;
  fileSize?: number;
  // Playback specifics
  starterPreset?: 'midnight-cassette' | 'rain-vinyl' | 'modular-dawn';
  hasLocalBlob?: boolean;
  directUrl?: string;
  previewUrl?: string;
  embedUrl?: string;
  externalUrl?: string;
  youtubeId?: string;
  spotifyId?: string;
  spotifyType?: 'track' | 'album' | 'playlist' | 'artist';
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
}

export interface DownloadRecord {
  id: string;
  trackId?: string;
  title: string;
  artist: string;
  source: TrackSource | 'playlist';
  format: string;
  progress: number; // 0..100
  status: 'queued' | 'downloading' | 'completed' | 'failed';
  bytesLoaded?: number;
  bytesTotal?: number;
  error?: string;
  timestamp: number;
}

export interface PluginState {
  localEngine: boolean;
  spotify: boolean;
  youtube: boolean;
  archive: boolean;
  audius: boolean;
  equalizer: boolean;
  visualizer: boolean;
}

export interface CustomPlugin {
  id: string;
  name: string;
  description: string;
  feedUrl: string;
  enabled: boolean;
  addedAt: number;
}

export interface SpotifyProfile {
  id: string;
  displayName: string;
  product: string;
  avatarUrl: string;
}

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  totalTracks: number;
  owner: string;
}

export type ActiveView =
  | 'library'
  | 'discover'
  | 'spotify'
  | 'youtube'
  | 'downloads'
  | 'plugins'
  | 'queue'
  | `playlist:${string}`;

export type RepeatMode = 'off' | 'all' | 'one';

export const EQ_BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6, 5, 4, 2, 0, 0, 0, 1, 2, 2],
  'Vocal Clarity': [-2, -1, 0, 2, 4, 4, 3, 2, 0, -1],
  Acoustic: [3, 2, 1, 1, 0, 1, 2, 3, 3, 2],
  'Late Night': [3, 2, 1, 0, -1, -1, 0, 1, 2, 1],
  Electronic: [5, 4, 2, 0, -1, 1, 2, 3, 4, 4],
};
