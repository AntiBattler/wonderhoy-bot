import { useCallback, useEffect, useState } from 'react';
import { StickerStudio } from './components/StickerStudio.tsx';
import { CharacterDirectory } from './components/CharacterDirectory.tsx';
import { CommandsView, SetupGuide } from './components/CommandsAndSetup.tsx';
import type {
  BotStatusSnapshot,
  CharacterEntry,
  CharacterPreviewEntry,
} from './types.ts';

type ActiveTab = 'studio' | 'characters' | 'commands' | 'setup';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [characters, setCharacters] = useState<CharacterEntry[]>([]);
  const [previews, setPreviews] = useState<CharacterPreviewEntry[]>([]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<number>(47);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [botStatus, setBotStatus] = useState<BotStatusSnapshot | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  const fetchBotStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/bot/status');
      if (res.ok) {
        const data = (await res.json()) as BotStatusSnapshot;
        setBotStatus(data);
      }
    } catch {
      // Transient fetch error ignored
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const res = await fetch('/api/characters');
        if (!res.ok) {
          throw new Error('Failed to load character assets');
        }
        const payload = (await res.json()) as {
          characters: CharacterEntry[];
          previews: CharacterPreviewEntry[];
        };
        if (!active) return;
        setCharacters(payload.characters);
        setPreviews(payload.previews);
        const defaultEmu = payload.characters.find((c) => c.character === 'emu');
        if (defaultEmu) {
          setSelectedCharacterId(defaultEmu.id);
        } else if (payload.characters[0]) {
          setSelectedCharacterId(payload.characters[0].id);
        }
      } catch (err) {
        if (active) {
          setDataError(err instanceof Error ? err.message : 'Failed to load data');
        }
      } finally {
        if (active) setLoadingData(false);
      }
    };

    void loadInitial();
    void fetchBotStatus();

    const interval = window.setInterval(() => {
      void fetchBotStatus();
    }, 10000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [fetchBotStatus]);

  const handleUsePoseInStudio = (characterId: number) => {
    setSelectedCharacterId(characterId);
    setActiveTab('studio');
  };

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'studio', label: 'Sticker Studio' },
    { id: 'characters', label: 'Characters' },
    { id: 'commands', label: 'Commands' },
    { id: 'setup', label: 'Setup' },
  ];

  const primaryActionLabel =
    botStatus?.state === 'serverless'
      ? 'Serverless Ready'
      : botStatus?.state === 'online'
        ? 'Bot Online'
        : 'Connect Bot';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Wonderhoy Studio
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 border-slate-900'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0 hidden sm:block">
            <button
              type="button"
              onClick={() =>
                setActiveTab(
                  botStatus?.state === 'online' || botStatus?.state === 'serverless'
                    ? 'commands'
                    : 'setup',
                )
              }
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {activeTab === 'studio' && 'Project Sekai Sticker Generator'}
              {activeTab === 'characters' && 'Available Characters & Poses'}
              {activeTab === 'commands' && 'Discord Slash Commands & Runtime'}
              {activeTab === 'setup' && 'Discord Bot Setup'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {activeTab === 'studio' &&
                'Generates 296 × 256 transparent PNG stickers matching the Wonderhoy Discord bot renderer.'}
              {activeTab === 'characters' &&
                'Browse all 26 characters and 364 sticker poses available via /characters and /create.'}
              {activeTab === 'commands' &&
                'Inspect registered slash commands, supported interaction contexts, and live runtime status.'}
              {activeTab === 'setup' &&
                'Configure your Discord public key and bot token for serverless HTTP Interactions.'}
            </p>
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span>{characters.length} poses</span>
            <span aria-hidden="true">·</span>
            <span>{previews.length} characters</span>
            <span aria-hidden="true">·</span>
            <span>
              {botStatus?.state === 'serverless'
                ? 'Serverless Ready'
                : botStatus?.state === 'online'
                  ? 'Discord Connected'
                  : 'Local Studio Ready'}
            </span>
          </div>
        </div>

        {loadingData ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
            <div className="lg:col-span-5 h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
          </div>
        ) : dataError ? (
          <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
            {dataError}
          </div>
        ) : (
          <>
            {activeTab === 'studio' && (
              <StickerStudio
                characters={characters}
                previews={previews}
                selectedCharacterId={selectedCharacterId}
                onSelectCharacterId={setSelectedCharacterId}
                onStickerGenerated={() => void fetchBotStatus()}
              />
            )}
            {activeTab === 'characters' && (
              <CharacterDirectory
                characters={characters}
                previews={previews}
                onUsePoseInStudio={handleUsePoseInStudio}
              />
            )}
            {activeTab === 'commands' && (
              <CommandsView
                status={botStatus}
                isLoading={loadingStatus}
                onRefresh={() => void fetchBotStatus()}
                onOpenSetup={() => setActiveTab('setup')}
              />
            )}
            {activeTab === 'setup' && <SetupGuide status={botStatus} />}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Wonderhoy Bot Studio</span>
          <span>
            Inspired by{' '}
            <a
              href="https://github.com/TheOriginalAyaka/wonderhoy-bot"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-slate-800"
            >
              TheOriginalAyaka/wonderhoy-bot
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
