import { useState } from 'react';
import {
  Activity,
  Archive,
  ArrowRight,
  Disc3,
  Globe,
  Plug,
  Plus,
  Radio,
  SlidersHorizontal,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import { ActiveView, CustomPlugin, PluginState } from '../types/music';

interface PluginsViewProps {
  plugins: PluginState;
  customPlugins: CustomPlugin[];
  spotifyConfigured: boolean;
  spotifyConnected: boolean;
  youtubeApiConfigured: boolean;
  onTogglePlugin: (key: keyof PluginState) => void;
  onAddCustomPlugin: (plugin: Omit<CustomPlugin, 'id' | 'addedAt' | 'enabled'>) => void;
  onToggleCustomPlugin: (id: string) => void;
  onRemoveCustomPlugin: (id: string) => void;
  onNavigate: (view: ActiveView) => void;
  onOpenEq: () => void;
}

export function PluginsView({
  plugins,
  customPlugins,
  spotifyConfigured,
  spotifyConnected,
  youtubeApiConfigured,
  onTogglePlugin,
  onAddCustomPlugin,
  onToggleCustomPlugin,
  onRemoveCustomPlugin,
  onNavigate,
  onOpenEq,
}: PluginsViewProps) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [feedUrl, setFeedUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = feedUrl.trim();
    if (!trimmedName || !trimmedUrl) {
      setFormError('Enter both a plugin name and a valid HTTP/HTTPS JSON feed URL.');
      return;
    }
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      setFormError('Feed URL must start with https:// or http://.');
      return;
    }
    onAddCustomPlugin({
      name: trimmedName,
      description: description.trim() || `Custom JSON audio feed from ${trimmedUrl}`,
      feedUrl: trimmedUrl,
    });
    setName('');
    setDescription('');
    setFeedUrl('');
    setFormError(null);
    setShowAddModal(false);
  };

  const items: Array<{
    key: keyof PluginState;
    name: string;
    description: string;
    status: string;
    icon: React.ReactNode;
    actionLabel?: string;
    onAction?: () => void;
    locked?: boolean;
  }> = [
    {
      key: 'audius',
      name: 'Audius Open Music',
      description:
        'Stream trending indie, electronic, and hip-hop tracks with zero API keys. Supports full EQ, spectrum analyzer, and 1-click Save Offline.',
      status: plugins.audius ? 'Active · Offline downloads supported' : 'Disabled',
      icon: <Globe className="w-5 h-5 text-[#E5A93C]" />,
      actionLabel: 'Browse Audius',
      onAction: () => onNavigate('discover'),
    },
    {
      key: 'archive',
      name: 'Internet Archive Audio',
      description:
        'Search public-domain albums, live concerts, jazz, classical, and vintage recordings on Archive.org and download MP3/FLAC files offline.',
      status: plugins.archive ? 'Active · Offline downloads supported' : 'Disabled',
      icon: <Archive className="w-5 h-5 text-[#E5A93C]" />,
      actionLabel: 'Browse Archive',
      onAction: () => onNavigate('discover'),
    },
    {
      key: 'spotify',
      name: 'Spotify Plugin',
      description:
        'Import Spotify track, album, and playlist links via oEmbed, or connect your account via OAuth 2.0 for catalog search and playlists.',
      status: !plugins.spotify
        ? 'Disabled'
        : spotifyConnected
          ? 'Connected'
          : spotifyConfigured
            ? 'Ready to link'
            : 'Link importer active',
      icon: <Radio className="w-5 h-5 text-[#1DB954]" />,
      actionLabel: 'Open Spotify',
      onAction: () => onNavigate('spotify'),
    },
    {
      key: 'youtube',
      name: 'YouTube Plugin',
      description:
        'Import any YouTube or YouTube Music URL for embedded playback, and search music videos when YOUTUBE_API_KEY is configured.',
      status: !plugins.youtube
        ? 'Disabled'
        : youtubeApiConfigured
          ? 'API Search active'
          : 'URL importer active',
      icon: <Youtube className="w-5 h-5 text-[#E03E3E]" />,
      actionLabel: 'Open YouTube',
      onAction: () => onNavigate('youtube'),
    },
    {
      key: 'localEngine',
      name: 'Local Audio Engine',
      description:
        'Decode and persist MP3, WAV, FLAC, OGG, and M4A files in browser IndexedDB for offline desktop playback and direct downloads.',
      status: 'Always active · 100% offline',
      icon: <Disc3 className="w-5 h-5 text-[#E5A93C]" />,
      locked: true,
      actionLabel: 'Open Library',
      onAction: () => onNavigate('library'),
    },
    {
      key: 'equalizer',
      name: '10-Band Equalizer',
      description:
        'Studio Web Audio peaking EQ covering 32 Hz to 16 kHz with preamp gain and six acoustic presets.',
      status: plugins.equalizer ? 'Enabled' : 'Bypassed',
      icon: <SlidersHorizontal className="w-5 h-5 text-[#E5A93C]" />,
      actionLabel: 'Configure EQ',
      onAction: onOpenEq,
    },
    {
      key: 'visualizer',
      name: 'Spectrum Analyzer',
      description:
        'Real-time FFT frequency bar visualizer synced to local files, studio WAV tracks, and direct audio streams.',
      status: plugins.visualizer ? 'Enabled' : 'Hidden',
      icon: <Activity className="w-5 h-5 text-[#A0A4B0]" />,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/8">
        <div>
          <div className="text-xs text-[#E5A93C]">Extensions</div>
          <h1 className="font-display text-3xl font-semibold text-[#F4F4F6] mt-1">Plugins</h1>
          <p className="text-sm text-[#A0A4B0] mt-1">
            Enable built-in music sources or add your own custom JSON audio feed plugins.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0E0F12] text-xs font-semibold hover:bg-[#EDB857] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Custom Plugin
        </button>
      </div>

      {/* Built-in Plugins */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item) => {
          const isOn = plugins[item.key];
          return (
            <div
              key={item.key}
              className="rounded-xl border border-white/8 bg-[#16181D] p-5 flex flex-col justify-between gap-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#0E0F12] border border-white/8 flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold text-[#F4F4F6]">
                      {item.name}
                    </h2>
                    <div className="text-xs text-[#6C717F] mt-0.5">{item.status}</div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={item.locked}
                  onClick={() => onTogglePlugin(item.key)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap shrink-0 ${
                    isOn
                      ? 'bg-[#E5A93C]/20 text-[#E5A93C] hover:bg-[#E5A93C]/30'
                      : 'bg-white/8 text-[#A0A4B0] hover:text-[#F4F4F6]'
                  }`}
                >
                  {isOn ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <p className="text-xs text-[#A0A4B0] leading-relaxed">{item.description}</p>

              {item.onAction && (
                <div className="pt-3 border-t border-white/6 flex justify-end">
                  <button
                    type="button"
                    onClick={item.onAction}
                    className="text-xs font-medium text-[#F4F4F6] hover:text-[#E5A93C] flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {item.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Custom User Plugins */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
          Custom Plugins ({customPlugins.length})
        </h2>
        {customPlugins.length === 0 ? (
          <div className="py-10 px-6 rounded-xl border border-dashed border-white/12 text-center text-xs text-[#6C717F]">
            No custom plugins installed yet. Click &ldquo;Add Custom Plugin&rdquo; to load any JSON feed returning{' '}
            <code className="text-[#A0A4B0]">{`{ tracks: [{ title, artist, url }] }`}</code>.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {customPlugins.map((cp) => (
              <div
                key={cp.id}
                className="rounded-xl border border-white/8 bg-[#16181D] p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#0E0F12] border border-white/8 flex items-center justify-center shrink-0">
                      <Plug className="w-4 h-4 text-[#A0A4B0]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#F4F4F6] truncate">{cp.name}</h3>
                      <p className="text-[11px] font-mono text-[#6C717F] truncate">{cp.feedUrl}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleCustomPlugin(cp.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        cp.enabled ? 'bg-[#E5A93C]/20 text-[#E5A93C]' : 'bg-white/8 text-[#A0A4B0]'
                      }`}
                    >
                      {cp.enabled ? 'Enabled' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveCustomPlugin(cp.id)}
                      className="p-1.5 rounded text-[#6C717F] hover:text-[#E03E3E] cursor-pointer"
                      aria-label={`Remove ${cp.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#A0A4B0]">{cp.description}</p>
                {cp.enabled && (
                  <div className="pt-2 border-t border-white/6 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onNavigate('discover')}
                      className="text-xs font-medium text-[#F4F4F6] hover:text-[#E5A93C] flex items-center gap-1 cursor-pointer"
                    >
                      Open in Discover
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add Custom Plugin Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowAddModal(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/12 bg-[#16181D] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Add Custom Audio Plugin
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-[#A0A4B0] hover:text-[#F4F4F6] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#A0A4B0]">
              Connect any public JSON audio feed containing an array of tracks with{' '}
              <code>title</code>, <code>artist</code>, and <code>url</code> fields.
            </p>
            <form onSubmit={handleSubmitCustom} className="space-y-3">
              <div>
                <label className="block text-xs text-[#A0A4B0] mb-1">Plugin Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Lo-Fi Feed"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A0A4B0] mb-1">JSON Feed URL</label>
                <input
                  type="url"
                  value={feedUrl}
                  onChange={(e) => setFeedUrl(e.target.value)}
                  placeholder="https://example.com/tracks.json"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A0A4B0] mb-1">Description (optional)</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Public domain instrumental radio feed"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E0F12] border border-white/12 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
              {formError && <p className="text-xs text-[#E03E3E]">{formError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-white/12 text-xs text-[#A0A4B0] hover:text-[#F4F4F6] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#E5A93C] text-[#0E0F12] text-xs font-semibold hover:bg-[#EDB857] cursor-pointer"
                >
                  Install Plugin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
