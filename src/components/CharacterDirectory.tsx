import { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import type { CharacterEntry, CharacterPreviewEntry } from '../types.ts';

interface CharacterDirectoryProps {
  characters: CharacterEntry[];
  previews: CharacterPreviewEntry[];
  onUsePoseInStudio: (characterId: number) => void;
}

export function CharacterDirectory({
  characters,
  previews,
  onUsePoseInStudio,
}: CharacterDirectoryProps) {
  const [selectedCharId, setSelectedCharId] = useState<string>(previews[0]?.id ?? 'airi');
  const [query, setQuery] = useState('');

  const filteredPreviews = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return previews;
    return previews.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.name_jp.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q),
    );
  }, [previews, query]);

  const activePreview = useMemo(
    () => previews.find((p) => p.id === selectedCharId) ?? previews[0],
    [previews, selectedCharId],
  );

  const posesForActive = useMemo(() => {
    if (!activePreview) return [];
    return characters.filter(
      (c) => c.character.toLowerCase() === activePreview.id.toLowerCase(),
    );
  }, [characters, activePreview]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: 26 Character Roster */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Character Roster</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {previews.length} characters · {characters.length} total poses
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name or Japanese title..."
            aria-label="Filter characters"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto pr-1">
          {filteredPreviews.map((charPrev) => {
            const poseCount = characters.filter(
              (c) => c.character.toLowerCase() === charPrev.id.toLowerCase(),
            ).length;
            const isSelected = activePreview?.id === charPrev.id;
            return (
              <button
                key={charPrev.id}
                type="button"
                onClick={() => setSelectedCharId(charPrev.id)}
                className={`w-full flex items-center justify-between gap-3 py-2.5 px-3 text-left rounded-lg transition-colors cursor-pointer ${
                  isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={charPrev.localImg ? `/assets/img/${charPrev.localImg}` : charPrev.img}
                    alt={charPrev.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {charPrev.name}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <span>{charPrev.name_jp}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{charPrev.color}</span>
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                  {poseCount} poses
                </span>
              </button>
            );
          })}
          {filteredPreviews.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500">
              No characters match &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </section>

      {/* Right: /characters Embed Preview + Pose Gallery */}
      <div className="lg:col-span-7 space-y-6">
        {activePreview && (
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{activePreview.name}</h2>
                <p className="text-xs text-slate-500 flex items-center gap-2">
                  <span>{activePreview.name_jp}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activePreview.color}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{posesForActive.length} poses</span>
                </p>
              </div>
              {posesForActive[0] && (
                <button
                  type="button"
                  onClick={() => onUsePoseInStudio(posesForActive[0].id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open in Studio
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {posesForActive.map((pose) => (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => onUsePoseInStudio(pose.id)}
                  className="group flex flex-col items-center p-3 rounded-lg border border-slate-200 hover:border-slate-900 bg-white transition-colors cursor-pointer"
                >
                  <div className="w-full aspect-[296/256] flex items-center justify-center">
                    <img
                      src={`/assets/img/${pose.img}`}
                      alt={pose.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <span className="mt-2 text-xs font-medium text-slate-700 group-hover:text-slate-900 truncate w-full text-center">
                    {pose.name}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
