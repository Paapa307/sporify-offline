import { Track, TrackSource } from '../types/music';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sourceLabel(source: TrackSource | 'playlist'): string {
  switch (source) {
    case 'local':
      return 'Local File';
    case 'starter':
      return 'Studio WAV';
    case 'spotify':
      return 'Spotify';
    case 'youtube':
      return 'YouTube';
    case 'archive':
      return 'Archive.org';
    case 'audius':
      return 'Audius';
    case 'url':
      return 'Audio URL';
    case 'playlist':
      return 'Playlist';
  }
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 90) || 'track';
}

export function buildM3uContent(playlistName: string, tracks: Track[]): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${playlistName}`];
  for (const t of tracks) {
    const dur = Math.round(t.duration || -1);
    lines.push(`#EXTINF:${dur},${t.artist} - ${t.title}`);
    lines.push(t.externalUrl || t.directUrl || t.previewUrl || `${sanitizeFilename(`${t.artist} - ${t.title}`)}.${(t.format || 'wav').toLowerCase()}`);
  }
  return lines.join('\n') + '\n';
}

export function safeExternalHref(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}
