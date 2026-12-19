import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSpotifySession,
  getRedirectUri,
  getSpotifySession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSpotifySession,
} from './server/oauthHelpers.ts';

const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
const SPOTIFY_SCOPE =
  'user-read-private user-read-email playlist-read-private playlist-read-collaborative user-library-read user-top-read';

const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB safety cap
const AUDIO_EXT_RE = /\.(mp3|wav|ogg|flac|m4a|aac|webm)$/i;

const app = express();
// Nginx terminates TLS upstream and forwards X-Forwarded-Proto: https.
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP and HTTPS URLs are allowed');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === '0.0.0.0'
  ) {
    throw new Error('Blocked host');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Blocked private IP address');
    }
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Host resolves to a restricted address');
  }
  return parsed;
}

function sanitizeFilename(input: string, fallback: string): string {
  const cleaned = input.replace(/[^\w.\- ]+/g, '_').trim().slice(0, 100);
  return cleaned || fallback;
}

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractSpotifyResource(
  input: string,
): { type: 'track' | 'album' | 'playlist' | 'artist'; id: string; canonicalUrl: string } | null {
  const trimmed = input.trim();
  const uriMatch = /^spotify:(track|album|playlist|artist):([a-zA-Z0-9]+)$/.exec(trimmed);
  if (uriMatch) {
    const type = uriMatch[1] as 'track' | 'album' | 'playlist' | 'artist';
    const id = uriMatch[2];
    return { type, id, canonicalUrl: `https://open.spotify.com/${type}/${id}` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.toLowerCase() !== 'open.spotify.com') return null;
    const parts = parsed.pathname.split('/').filter(Boolean);
    const cleanParts = parts[0]?.startsWith('intl-') ? parts.slice(1) : parts;
    const type = cleanParts[0];
    const id = cleanParts[1];
    if (
      (type === 'track' || type === 'album' || type === 'playlist' || type === 'artist') &&
      id &&
      /^[a-zA-Z0-9]+$/.test(id)
    ) {
      return { type, id, canonicalUrl: `https://open.spotify.com/${type}/${id}` };
    }
  } catch {
    return null;
  }
  return null;
}

async function getValidSpotifyAccessToken(sessionId: string | undefined): Promise<string | null> {
  const session = getSpotifySession(sessionId);
  if (!session) return null;
  if (Date.now() < session.tokenExpiresAt) return session.accessToken;

  const clientId = process.env['SPOTIFY_CLIENT_ID'];
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'];
  if (!session.refreshToken || !clientId || !clientSecret || !sessionId) {
    deleteSpotifySession(sessionId);
    return null;
  }
  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
    });
    if (!resp.ok) {
      deleteSpotifySession(sessionId);
      return null;
    }
    const data = (await resp.json()) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
    };
    if (!data.access_token) {
      deleteSpotifySession(sessionId);
      return null;
    }
    saveSpotifySession(
      sessionId,
      data.access_token,
      data.expires_in ?? 3600,
      data.refresh_token ?? session.refreshToken,
    );
    return data.access_token;
  } catch {
    return null;
  }
}

async function spotifyFetch(
  accessToken: string,
  apiPath: string,
): Promise<{ status: number; data: unknown }> {
  const resp = await fetch(`${SPOTIFY_API_BASE}${apiPath}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await resp.json().catch(() => ({}))) as unknown;
  return { status: resp.status, data };
}

function mapSpotifyTrackItem(raw: Record<string, unknown>) {
  const album = (raw['album'] as Record<string, unknown> | undefined) ?? {};
  const images = (album['images'] as Array<{ url?: string }> | undefined) ?? [];
  const artists = (raw['artists'] as Array<{ name?: string }> | undefined) ?? [];
  const externalUrls = (raw['external_urls'] as { spotify?: string } | undefined) ?? {};
  const id = typeof raw['id'] === 'string' ? raw['id'] : '';
  return {
    id: `spotify:${id}`,
    spotifyId: id,
    title: typeof raw['name'] === 'string' ? raw['name'] : 'Unknown Track',
    artist: artists.map((a) => a.name).filter(Boolean).join(', ') || 'Unknown Artist',
    album: typeof album['name'] === 'string' ? album['name'] : 'Spotify',
    duration: Math.round(((raw['duration_ms'] as number | undefined) ?? 0) / 1000),
    coverUrl: images[0]?.url || '',
    source: 'spotify' as const,
    previewUrl: typeof raw['preview_url'] === 'string' ? raw['preview_url'] : undefined,
    externalUrl: externalUrls.spotify || (id ? `https://open.spotify.com/track/${id}` : ''),
    embedUrl: id ? `https://open.spotify.com/embed/track/${id}?utm_source=generator&theme=0` : '',
  };
}

// ---------------------------------------------------------------------------
// Plugin status & Spotify OAuth endpoints
// ---------------------------------------------------------------------------

app.get('/api/plugins/status', (_req, res) => {
  res.json({
    spotifyConfigured: Boolean(
      process.env['SPOTIFY_CLIENT_ID'] && process.env['SPOTIFY_CLIENT_SECRET'],
    ),
    youtubeApiConfigured: Boolean(process.env['YOUTUBE_API_KEY']),
    redirectUri: getRedirectUri('/auth/callback'),
  });
});

app.get('/api/auth/spotify/url', (_req, res) => {
  const clientId = process.env['SPOTIFY_CLIENT_ID'];
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'];
  if (!clientId || !clientSecret) {
    res.status(400).json({
      error:
        'Spotify credentials are not configured yet. Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce, codeChallenge } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: getRedirectUri('/auth/callback'),
    scope: SPOTIFY_SCOPE,
    state,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    show_dialog: 'true',
  });
  res.json({ url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

  const stateCheck = consumeOAuthState(state, stateNonce);
  if (error || !code || !stateCheck.valid || !stateCheck.codeVerifier) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
    return;
  }

  const clientId = process.env['SPOTIFY_CLIENT_ID'] || '';
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET'] || '';
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Spotify credentials missing on server'));
    return;
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
        code_verifier: stateCheck.codeVerifier,
      }),
    });

    const tokenData = (await tokenResp.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSpotifySession(
      sessionId,
      tokenData.access_token,
      tokenData.expires_in ?? 3600,
      tokenData.refresh_token,
    );
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Spotify OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Spotify token exchange failed'));
  }
});

app.get('/api/auth/spotify/status', async (req, res) => {
  const configured = Boolean(
    process.env['SPOTIFY_CLIENT_ID'] && process.env['SPOTIFY_CLIENT_SECRET'],
  );
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getValidSpotifyAccessToken(sid);
  if (!accessToken) {
    res.json({ configured, connected: false, profile: null });
    return;
  }
  try {
    const me = await spotifyFetch(accessToken, '/me');
    if (me.status !== 200) {
      res.json({ configured, connected: false, profile: null });
      return;
    }
    const raw = me.data as Record<string, unknown>;
    const images = (raw['images'] as Array<{ url?: string }> | undefined) ?? [];
    res.json({
      configured,
      connected: true,
      profile: {
        id: typeof raw['id'] === 'string' ? raw['id'] : '',
        displayName: typeof raw['display_name'] === 'string' ? raw['display_name'] : 'Spotify User',
        product: typeof raw['product'] === 'string' ? raw['product'] : 'free',
        avatarUrl: images[0]?.url || '',
      },
    });
  } catch {
    res.json({ configured, connected: true, profile: null });
  }
});

app.post('/api/auth/spotify/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSpotifySession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Spotify Plugin Routes (oEmbed works without OAuth; API routes use session)
// ---------------------------------------------------------------------------

app.get('/api/spotify/oembed', async (req, res) => {
  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
  const resource = extractSpotifyResource(rawUrl);
  if (!resource) {
    res.status(400).json({ error: 'Enter a valid Spotify track, album, or playlist URL.' });
    return;
  }
  try {
    const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(resource.canonicalUrl)}`;
    const resp = await fetch(oembedUrl);
    if (!resp.ok) {
      res.status(404).json({ error: 'Spotify could not resolve this link.' });
      return;
    }
    const data = (await resp.json()) as {
      title?: string;
      thumbnail_url?: string;
      provider_name?: string;
      html?: string;
    };
    res.json({
      id: `spotify:${resource.type}:${resource.id}`,
      spotifyId: resource.id,
      resourceType: resource.type,
      title: data.title || 'Spotify Item',
      artist: data.provider_name || 'Spotify',
      album: resource.type === 'playlist' ? 'Spotify Playlist' : resource.type === 'album' ? 'Spotify Album' : 'Spotify',
      coverUrl: data.thumbnail_url || '',
      externalUrl: resource.canonicalUrl,
      embedUrl: `https://open.spotify.com/embed/${resource.type}/${resource.id}?utm_source=generator&theme=0`,
    });
  } catch {
    res.status(500).json({ error: 'Failed to reach Spotify oEmbed service.' });
  }
});

app.get('/api/spotify/search', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  if (!q) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getValidSpotifyAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({ error: 'Connect your Spotify account to search the catalog.' });
    return;
  }
  try {
    const result = await spotifyFetch(
      accessToken,
      `/search?q=${encodeURIComponent(q)}&type=track&limit=20`,
    );
    if (result.status !== 200) {
      res.status(result.status).json({ error: 'Spotify search request failed.' });
      return;
    }
    const payload = result.data as { tracks?: { items?: Array<Record<string, unknown>> } };
    const items = (payload.tracks?.items ?? []).filter(Boolean).map(mapSpotifyTrackItem);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to query Spotify.' });
  }
});

app.get('/api/spotify/playlists', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getValidSpotifyAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({ error: 'Connect your Spotify account first.' });
    return;
  }
  try {
    const result = await spotifyFetch(accessToken, '/me/playlists?limit=30');
    if (result.status !== 200) {
      res.status(result.status).json({ error: 'Could not load Spotify playlists.' });
      return;
    }
    const payload = result.data as { items?: Array<Record<string, unknown>> };
    const items = (payload.items ?? [])
      .filter(Boolean)
      .map((pl) => {
        const images = (pl['images'] as Array<{ url?: string }> | undefined) ?? [];
        const tracks = (pl['tracks'] as { total?: number } | undefined) ?? {};
        const owner = (pl['owner'] as { display_name?: string } | undefined) ?? {};
        return {
          id: typeof pl['id'] === 'string' ? pl['id'] : '',
          name: typeof pl['name'] === 'string' ? pl['name'] : 'Untitled Playlist',
          description: typeof pl['description'] === 'string' ? pl['description'] : '',
          coverUrl: images[0]?.url || '',
          totalTracks: tracks.total ?? 0,
          owner: owner.display_name || 'Spotify',
        };
      });
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to load Spotify playlists.' });
  }
});

app.get('/api/spotify/playlists/:id/tracks', async (req, res) => {
  const playlistId = req.params['id'] || '';
  if (!/^[a-zA-Z0-9]+$/.test(playlistId)) {
    res.status(400).json({ error: 'Invalid playlist ID.' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getValidSpotifyAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({ error: 'Connect your Spotify account first.' });
    return;
  }
  try {
    const result = await spotifyFetch(
      accessToken,
      `/playlists/${playlistId}/tracks?limit=50`,
    );
    if (result.status !== 200) {
      res.status(result.status).json({ error: 'Could not load playlist tracks.' });
      return;
    }
    const payload = result.data as { items?: Array<{ track?: Record<string, unknown> }> };
    const items = (payload.items ?? [])
      .map((entry) => entry.track)
      .filter((t): t is Record<string, unknown> => Boolean(t && t['id']))
      .map(mapSpotifyTrackItem);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to load playlist tracks.' });
  }
});

app.get('/api/spotify/saved-tracks', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const accessToken = await getValidSpotifyAccessToken(sid);
  if (!accessToken) {
    res.status(401).json({ error: 'Connect your Spotify account first.' });
    return;
  }
  try {
    const result = await spotifyFetch(accessToken, '/me/tracks?limit=40');
    if (result.status !== 200) {
      res.status(result.status).json({ error: 'Could not load liked songs.' });
      return;
    }
    const payload = result.data as { items?: Array<{ track?: Record<string, unknown> }> };
    const items = (payload.items ?? [])
      .map((entry) => entry.track)
      .filter((t): t is Record<string, unknown> => Boolean(t && t['id']))
      .map(mapSpotifyTrackItem);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to load liked songs.' });
  }
});

// ---------------------------------------------------------------------------
// YouTube Plugin Routes (oEmbed works without key; Search uses YOUTUBE_API_KEY)
// ---------------------------------------------------------------------------

app.get('/api/youtube/oembed', async (req, res) => {
  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
  const videoId = extractYouTubeVideoId(rawUrl);
  if (!videoId) {
    res.status(400).json({ error: 'Enter a valid YouTube video URL or 11-character video ID.' });
    return;
  }
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
    const resp = await fetch(oembedUrl);
    if (!resp.ok) {
      res.status(404).json({ error: 'YouTube video not found or embedding is disabled.' });
      return;
    }
    const data = (await resp.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    res.json({
      id: `youtube:${videoId}`,
      youtubeId: videoId,
      title: data.title || 'YouTube Video',
      artist: data.author_name || 'YouTube Creator',
      album: 'YouTube',
      duration: 0,
      coverUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      source: 'youtube' as const,
      externalUrl: canonicalUrl,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&enablejsapi=1&rel=0`,
    });
  } catch {
    res.status(500).json({ error: 'Failed to reach YouTube oEmbed service.' });
  }
});

app.get('/api/youtube/search', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  if (!q) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const apiKey = process.env['YOUTUBE_API_KEY'];
  if (!apiKey) {
    res.status(400).json({
      error:
        'YOUTUBE_API_KEY is not configured in Settings > Secrets. Paste any YouTube URL above to import and play instantly.',
      needsApiKey: true,
    });
    return;
  }
  try {
    const searchParams = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10',
      maxResults: '18',
      q,
      key: apiKey,
    });
    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
    );
    if (!resp.ok) {
      const errBody = (await resp.json().catch(() => ({}))) as { error?: { message?: string } };
      res.status(resp.status).json({
        error: errBody.error?.message || 'YouTube Data API search failed.',
      });
      return;
    }
    const payload = (await resp.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
        };
      }>;
    };
    const items = (payload.items ?? [])
      .filter((item) => Boolean(item.id?.videoId))
      .map((item) => {
        const videoId = item.id!.videoId!;
        return {
          id: `youtube:${videoId}`,
          youtubeId: videoId,
          title: item.snippet?.title || 'YouTube Track',
          artist: item.snippet?.channelTitle || 'YouTube',
          album: 'YouTube',
          duration: 0,
          coverUrl:
            item.snippet?.thumbnails?.high?.url ||
            item.snippet?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          source: 'youtube' as const,
          externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&enablejsapi=1&rel=0`,
        };
      });
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to search YouTube.' });
  }
});

// ---------------------------------------------------------------------------
// Safe Direct Audio File Download Proxy (anti-SSRF + MIME & size checks)
// ---------------------------------------------------------------------------

app.get('/api/download/proxy', async (req, res) => {
  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
  const requestedName = typeof req.query['filename'] === 'string' ? req.query['filename'] : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Audio URL is required.' });
    return;
  }

  try {
    let currentUrl = await assertSafeExternalUrl(rawUrl);
    let upstream: Response | null = null;
    for (let hop = 0; hop < 4; hop++) {
      const resp = await fetch(currentUrl.toString(), {
        redirect: 'manual',
        headers: { 'User-Agent': 'WaveDeskAudioPlayer/1.0' },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location');
        if (!location) throw new Error('Invalid redirect');
        currentUrl = await assertSafeExternalUrl(new URL(location, currentUrl).toString());
        continue;
      }
      upstream = resp;
      break;
    }
    if (!upstream || !upstream.ok || !upstream.body) {
      res.status(400).json({ error: 'Could not download audio from the provided URL.' });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const looksLikeAudioPath = AUDIO_EXT_RE.test(currentUrl.pathname);
    const isAllowedMime =
      contentType.startsWith('audio/') ||
      contentType.includes('application/ogg') ||
      (looksLikeAudioPath && contentType.includes('application/octet-stream'));

    if (!isAllowedMime) {
      res.status(415).json({
        error: 'This URL does not point to a direct audio file (MP3, WAV, OGG, FLAC, M4A, AAC).',
      });
      return;
    }

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > MAX_AUDIO_BYTES) {
      res.status(413).json({ error: 'Audio file exceeds the 50 MB download limit.' });
      return;
    }

    const pathBase = path.basename(currentUrl.pathname) || 'audio-track.mp3';
    const safeName = sanitizeFilename(requestedName || pathBase, 'audio-track.mp3');
    res.setHeader('Content-Type', contentType.split(';')[0] || 'audio/mpeg');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (declaredLength > 0) {
      res.setHeader('Content-Length', String(declaredLength));
    }

    const reader = upstream.body.getReader();
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_AUDIO_BYTES) {
          reader.cancel().catch(() => {});
          res.destroy();
          return;
        }
        res.write(Buffer.from(value));
      }
    }
    res.end();
  } catch (err) {
    console.error('Download proxy error:', err);
    if (!res.headersSent) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to fetch the requested audio URL.',
      });
    } else {
      res.end();
    }
  }
});

// ---------------------------------------------------------------------------
// Open Music Plugins (No API Key Required: Internet Archive & Audius)
// ---------------------------------------------------------------------------

app.get('/api/archive/search', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  const safeQuery = q ? `(${q}) AND mediatype:audio` : 'mediatype:audio AND (collection:opensource_audio OR collection:audio_music)';
  try {
    const params = new URLSearchParams({
      q: safeQuery,
      rows: '18',
      page: '1',
      output: 'json',
      'sort[]': q ? 'downloads desc' : 'downloads desc',
    });
    ['identifier', 'title', 'creator', 'year', 'downloads'].forEach((f) =>
      params.append('fl[]', f),
    );
    const resp = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
      headers: { 'User-Agent': 'WaveDeskAudioPlayer/1.0' },
    });
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Internet Archive search unavailable.' });
      return;
    }
    const payload = (await resp.json()) as {
      response?: {
        docs?: Array<{
          identifier?: string;
          title?: string;
          creator?: string | string[];
          year?: number | string;
          downloads?: number;
        }>;
      };
    };
    const items = (payload.response?.docs ?? [])
      .filter((d) => typeof d.identifier === 'string' && d.identifier.length > 0)
      .map((d) => {
        const id = d.identifier!;
        const creator = Array.isArray(d.creator) ? d.creator.join(', ') : d.creator;
        return {
          identifier: id,
          title: d.title || id,
          artist: creator || 'Internet Archive',
          year: d.year ? String(d.year) : '',
          downloads: d.downloads || 0,
          coverUrl: `https://archive.org/services/img/${encodeURIComponent(id)}`,
          externalUrl: `https://archive.org/details/${encodeURIComponent(id)}`,
        };
      });
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to reach Internet Archive.' });
  }
});

app.get('/api/archive/tracks/:identifier', async (req, res) => {
  const identifier = req.params['identifier'] || '';
  if (!/^[a-zA-Z0-9._-]+$/.test(identifier)) {
    res.status(400).json({ error: 'Invalid Archive identifier.' });
    return;
  }
  try {
    const resp = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
      headers: { 'User-Agent': 'WaveDeskAudioPlayer/1.0' },
    });
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Could not load Internet Archive item metadata.' });
      return;
    }
    const data = (await resp.json()) as {
      metadata?: { title?: string; creator?: string | string[] };
      files?: Array<{
        name?: string;
        title?: string;
        artist?: string;
        length?: string | number;
        size?: string | number;
        format?: string;
      }>;
    };
    const albumTitle = data.metadata?.title || identifier;
    const defaultArtist = Array.isArray(data.metadata?.creator)
      ? data.metadata!.creator.join(', ')
      : data.metadata?.creator || 'Internet Archive';
    const audioFiles = (data.files ?? [])
      .filter((f) => {
        const name = (f.name || '').toLowerCase();
        return (
          (name.endsWith('.mp3') || name.endsWith('.ogg') || name.endsWith('.flac')) &&
          !name.includes('_64kb') &&
          !name.includes('.png')
        );
      })
      .slice(0, 25)
      .map((f) => {
        const name = f.name!;
        const ext = name.split('.').pop()?.toUpperCase() || 'MP3';
        const directUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`;
        const rawLen = typeof f.length === 'string' ? parseFloat(f.length) : Number(f.length || 0);
        return {
          id: `archive:${identifier}:${name}`,
          title: f.title || name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          artist: f.artist || defaultArtist,
          album: albumTitle,
          duration: Number.isFinite(rawLen) && rawLen > 0 ? Math.round(rawLen) : 0,
          coverUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
          source: 'archive' as const,
          format: ext,
          fileSize: Number(f.size || 0) || undefined,
          directUrl,
          externalUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
        };
      });
    res.json({ items: audioFiles, album: albumTitle });
  } catch {
    res.status(500).json({ error: 'Failed to load tracks from Internet Archive.' });
  }
});

let cachedAudiusHost: { host: string; expiresAt: number } | null = null;

async function getAudiusHost(): Promise<string> {
  if (cachedAudiusHost && cachedAudiusHost.expiresAt > Date.now()) {
    return cachedAudiusHost.host;
  }
  const resp = await fetch('https://api.audius.co');
  if (!resp.ok) throw new Error('Audius discovery unavailable');
  const json = (await resp.json()) as { data?: string[] };
  const host = json.data?.[0];
  if (!host) throw new Error('No Audius host available');
  cachedAudiusHost = { host, expiresAt: Date.now() + 10 * 60 * 1000 };
  return host;
}

function mapAudiusTrack(host: string, raw: Record<string, unknown>) {
  const id = typeof raw['id'] === 'string' ? raw['id'] : '';
  const user = (raw['user'] as { name?: string } | undefined) ?? {};
  const artwork = (raw['artwork'] as Record<string, string> | undefined) ?? {};
  const coverUrl = artwork['480x480'] || artwork['150x150'] || artwork['1000x1000'] || '';
  const permalink = typeof raw['permalink'] === 'string' ? raw['permalink'] : '';
  return {
    id: `audius:${id}`,
    title: typeof raw['title'] === 'string' ? raw['title'] : 'Untitled Track',
    artist: user.name || 'Audius Artist',
    album: typeof raw['genre'] === 'string' && raw['genre'] ? raw['genre'] : 'Audius',
    duration: Number(raw['duration'] || 0) || 0,
    coverUrl,
    source: 'audius' as const,
    format: 'MP3',
    directUrl: `${host}/v1/tracks/${encodeURIComponent(id)}/stream?app_name=WaveDesk`,
    externalUrl: permalink ? `https://audius.co${permalink}` : 'https://audius.co',
  };
}

app.get('/api/audius/trending', async (_req, res) => {
  try {
    const host = await getAudiusHost();
    const resp = await fetch(`${host}/v1/tracks/trending?app_name=WaveDesk&limit=18`);
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Audius trending request failed.' });
      return;
    }
    const payload = (await resp.json()) as { data?: Array<Record<string, unknown>> };
    const items = (payload.data ?? [])
      .filter((t) => Boolean(t['id']))
      .map((t) => mapAudiusTrack(host, t));
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to reach Audius open music network.' });
  }
});

app.get('/api/audius/search', async (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  if (!q) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  try {
    const host = await getAudiusHost();
    const resp = await fetch(
      `${host}/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=WaveDesk&limit=20`,
    );
    if (!resp.ok) {
      res.status(resp.status).json({ error: 'Audius search request failed.' });
      return;
    }
    const payload = (await resp.json()) as { data?: Array<Record<string, unknown>> };
    const items = (payload.data ?? [])
      .filter((t) => Boolean(t['id']))
      .map((t) => mapAudiusTrack(host, t));
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Failed to search Audius.' });
  }
});

app.get('/api/custom-plugin/fetch', async (req, res) => {
  const rawUrl = typeof req.query['url'] === 'string' ? req.query['url'].trim() : '';
  if (!rawUrl) {
    res.status(400).json({ error: 'Plugin feed URL is required.' });
    return;
  }
  try {
    const safeUrl = await assertSafeExternalUrl(rawUrl);
    const resp = await fetch(safeUrl.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'WaveDeskAudioPlayer/1.0' },
    });
    if (!resp.ok) {
      res.status(resp.status).json({ error: `Feed returned HTTP ${resp.status}.` });
      return;
    }
    const data = (await resp.json()) as unknown;
    const rawList = Array.isArray(data)
      ? data
      : typeof data === 'object' && data !== null && Array.isArray((data as { tracks?: unknown[] }).tracks)
        ? (data as { tracks: unknown[] }).tracks
        : typeof data === 'object' && data !== null && Array.isArray((data as { items?: unknown[] }).items)
          ? (data as { items: unknown[] }).items
          : [];
    const items = rawList
      .slice(0, 50)
      .filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null)
      .map((row, idx) => {
        const audioUrl =
          typeof row['url'] === 'string'
            ? row['url']
            : typeof row['audioUrl'] === 'string'
              ? row['audioUrl']
              : typeof row['streamUrl'] === 'string'
                ? row['streamUrl']
                : '';
        return {
          id: `custom:${safeUrl.hostname}:${typeof row['id'] === 'string' || typeof row['id'] === 'number' ? row['id'] : idx}`,
          title: typeof row['title'] === 'string' ? row['title'] : `Track ${idx + 1}`,
          artist: typeof row['artist'] === 'string' ? row['artist'] : safeUrl.hostname,
          album: typeof row['album'] === 'string' ? row['album'] : 'Custom Plugin',
          duration: Number(row['duration'] || 0) || 0,
          coverUrl: typeof row['coverUrl'] === 'string' ? row['coverUrl'] : '',
          source: 'url' as const,
          format: 'MP3',
          directUrl: audioUrl,
          externalUrl: audioUrl,
        };
      })
      .filter((item) => /^https?:\/\//i.test(item.directUrl));
    res.json({ items });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to fetch custom plugin feed.',
    });
  }
});

// ---------------------------------------------------------------------------
// Start Express + Vite dev middleware (or static dist in production)
// ---------------------------------------------------------------------------

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`WaveDesk server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
