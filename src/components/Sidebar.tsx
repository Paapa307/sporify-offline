import { useState } from 'react';
import {
  Check,
  Disc3,
  Download,
  Globe,
  Heart,
  Library,
  ListMusic,
  Plug,
  Plus,
  Radio,
  Trash2,
  WifiOff,
  X,
  Youtube,
} from 'lucide-react';
import { ActiveView, Playlist, PluginState } from '../types/music';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  playlists: Playlist[];
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (id: string) => void;
  plugins: PluginState;
  spotifyConnected: boolean;
  downloadsActiveCount: number;
  queueCount: number;
  libraryCount: number;
  offlineOnly: boolean;
  onToggleOfflineOnly: () => void;
  isOnline: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  playlists,
  onCreatePlaylist,
  onDeletePlaylist,
  plugins,
  spotifyConnected,
  downloadsActiveCount,
  queueCount,
  libraryCount,
  offlineOnly,
  onToggleOfflineOnly,
  isOnline,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState('');

  const handleSubmitPlaylist = () => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setDraftName('');
    setCreating(false);
  };

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      isActive
        ? 'bg-white/10 text-[#F4F4F6]'
        : 'text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/5'
    }`;

  const handleNav = (view: ActiveView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[248px] shrink-0 bg-[#121317] border-r border-white/8 flex flex-col transition-transform duration-200 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Wordmark */}
        <div className="h-14 px-5 flex items-center justify-between border-b border-white/8 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-[#E5A93C] text-[#0E0F12] flex items-center justify-center shrink-0">
              <Disc3 className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-[#F4F4F6] whitespace-nowrap">
              WaveDesk
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-[#A0A4B0] hover:text-[#F4F4F6]"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          <nav aria-label="Primary navigation" className="space-y-1">
            <button
              type="button"
              onClick={() => handleNav('library')}
              className={navItemClass(activeView === 'library')}
            >
              <span className="flex items-center gap-2.5">
                <Library className="w-4 h-4 shrink-0" />
                <span>Library</span>
              </span>
              <span className="font-mono-tabular text-xs text-[#6C717F]">{libraryCount}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNav('discover')}
              className={navItemClass(activeView === 'discover')}
            >
              <span className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 shrink-0" />
                <span>Discover</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleNav('queue')}
              className={navItemClass(activeView === 'queue')}
            >
              <span className="flex items-center gap-2.5">
                <ListMusic className="w-4 h-4 shrink-0" />
                <span>Play Queue</span>
              </span>
              <span className="font-mono-tabular text-xs text-[#6C717F]">{queueCount}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNav('downloads')}
              className={navItemClass(activeView === 'downloads')}
            >
              <span className="flex items-center gap-2.5">
                <Download className="w-4 h-4 shrink-0" />
                <span>Downloads</span>
              </span>
              {downloadsActiveCount > 0 && (
                <span className="font-mono-tabular text-xs text-[#E5A93C]">
                  {downloadsActiveCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNav('plugins')}
              className={navItemClass(activeView === 'plugins')}
            >
              <span className="flex items-center gap-2.5">
                <Plug className="w-4 h-4 shrink-0" />
                <span>Plugins</span>
              </span>
            </button>
          </nav>

          {/* Plugin Sources */}
          <div>
            <div className="px-3 mb-2 text-xs font-medium text-[#6C717F]">Plugins</div>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => handleNav('spotify')}
                className={navItemClass(activeView === 'spotify')}
              >
                <span className="flex items-center gap-2.5">
                  <Radio
                    className={`w-4 h-4 shrink-0 ${
                      plugins.spotify ? 'text-[#1DB954]' : 'text-[#6C717F]'
                    }`}
                  />
                  <span>Spotify</span>
                </span>
                <span className="text-[11px] text-[#6C717F]">
                  {!plugins.spotify ? 'Off' : spotifyConnected ? 'Linked' : 'Link'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleNav('youtube')}
                className={navItemClass(activeView === 'youtube')}
              >
                <span className="flex items-center gap-2.5">
                  <Youtube
                    className={`w-4 h-4 shrink-0 ${
                      plugins.youtube ? 'text-[#E03E3E]' : 'text-[#6C717F]'
                    }`}
                  />
                  <span>YouTube</span>
                </span>
                <span className="text-[11px] text-[#6C717F]">
                  {plugins.youtube ? 'Ready' : 'Off'}
                </span>
              </button>
            </div>
          </div>

          {/* Playlists */}
          <div>
            <div className="px-3 mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#6C717F]">Playlists</span>
              <button
                type="button"
                onClick={() => setCreating((prev) => !prev)}
                className="p-1 rounded text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/8 transition-colors cursor-pointer"
                aria-label="Create playlist"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {creating && (
              <div className="px-2 mb-2 flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmitPlaylist();
                    if (e.key === 'Escape') {
                      setCreating(false);
                      setDraftName('');
                    }
                  }}
                  placeholder="Playlist name"
                  autoFocus
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#0E0F12] border border-white/15 text-xs text-[#F4F4F6] placeholder-[#6C717F] focus:outline-none focus:border-[#E5A93C]"
                />
                <button
                  type="button"
                  onClick={handleSubmitPlaylist}
                  className="p-1.5 rounded-md bg-[#E5A93C] text-[#0E0F12] hover:bg-[#EDB857] cursor-pointer"
                  aria-label="Save playlist"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-0.5">
              {playlists.length === 0 ? (
                <p className="px-3 py-1.5 text-xs text-[#6C717F]">
                  No playlists yet. Click + to create one.
                </p>
              ) : (
                playlists.map((pl) => {
                  const viewKey: ActiveView = `playlist:${pl.id}`;
                  return (
                    <div key={pl.id} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleNav(viewKey)}
                        className={`${navItemClass(activeView === viewKey)} flex-1 min-w-0`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Heart className="w-3.5 h-3.5 shrink-0 text-[#6C717F]" />
                          <span className="truncate">{pl.name}</span>
                        </span>
                        <span className="font-mono-tabular text-xs text-[#6C717F] shrink-0">
                          {pl.trackIds.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePlaylist(pl.id)}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded text-[#6C717F] hover:text-[#E03E3E] transition-opacity cursor-pointer shrink-0"
                        aria-label={`Delete playlist ${pl.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Offline Mode Control */}
        <div className="p-3 border-t border-white/8 shrink-0">
          <button
            type="button"
            onClick={onToggleOfflineOnly}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              offlineOnly || !isOnline
                ? 'bg-[#E5A93C]/15 text-[#E5A93C]'
                : 'text-[#A0A4B0] hover:text-[#F4F4F6] hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>{!isOnline ? 'Offline Detected' : offlineOnly ? 'Offline Mode On' : 'Offline Mode'}</span>
            </span>
            <span className="text-[11px] opacity-80">{offlineOnly || !isOnline ? 'On' : 'Off'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
