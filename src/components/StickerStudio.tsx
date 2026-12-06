import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, RotateCcw, Search } from 'lucide-react';
import type { CharacterEntry, CharacterPreviewEntry } from '../types.ts';

interface StickerStudioProps {
  characters: CharacterEntry[];
  previews: CharacterPreviewEntry[];
  selectedCharacterId: number;
  onSelectCharacterId: (id: number) => void;
  onStickerGenerated?: () => void;
}

const DEFAULT_HORIZONTAL = 148;
const DEFAULT_VERTICAL = 55;
const DEFAULT_ROTATION = -1.0;
const DEFAULT_SIZE = 45;

export function StickerStudio({
  characters,
  previews,
  selectedCharacterId,
  onSelectCharacterId,
  onStickerGenerated,
}: StickerStudioProps) {
  const [text, setText] = useState('Wonderhoy!');
  const [horizontal, setHorizontal] = useState(DEFAULT_HORIZONTAL);
  const [vertical, setVertical] = useState(DEFAULT_VERTICAL);
  const [rotation, setRotation] = useState(DEFAULT_ROTATION);
  const [fontSize, setFontSize] = useState(DEFAULT_SIZE);
  const [ephemeral, setEphemeral] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copiedCommand, setCopiedCommand] = useState(false);

  const activeBlobUrlRef = useRef<string | null>(null);

  const selectedCharacter = useMemo(
    () => characters.find((c) => c.id === selectedCharacterId) ?? characters[0],
    [characters, selectedCharacterId],
  );

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return characters.filter((c) => {
      const matchesGroup =
        groupFilter === 'all' || c.character.toLowerCase() === groupFilter.toLowerCase();
      const matchesQuery =
        !q || c.name.toLowerCase().includes(q) || c.character.toLowerCase().includes(q);
      return matchesGroup && matchesQuery;
    });
  }, [characters, groupFilter, searchQuery]);

  useEffect(() => {
    if (!selectedCharacter) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setRenderError('Enter sticker text to generate a preview.');
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsRendering(true);
      setRenderError(null);
      try {
        const response = await fetch('/api/sticker', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            text,
            characterId: selectedCharacter.id,
            horizontal,
            vertical,
            rotation,
            fontSize,
          }),
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(payload.error || 'Failed to render sticker');
        }
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        if (activeBlobUrlRef.current) {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        }
        activeBlobUrlRef.current = objectUrl;
        setPreviewUrl(objectUrl);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setRenderError(err instanceof Error ? err.message : 'Render error');
        }
      } finally {
        setIsRendering(false);
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text, selectedCharacter, horizontal, vertical, rotation, fontSize]);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  const slashCommandText = useMemo(() => {
    if (!selectedCharacter) return '/create';
    const parts = [`/create text:${text}`, `character:${selectedCharacter.name}`];
    if (horizontal !== DEFAULT_HORIZONTAL) parts.push(`horizontal:${horizontal}`);
    if (vertical !== DEFAULT_VERTICAL) parts.push(`vertical:${vertical}`);
    if (rotation !== DEFAULT_ROTATION) parts.push(`rotation:${rotation}`);
    if (fontSize !== DEFAULT_SIZE) parts.push(`size:${fontSize}`);
    if (ephemeral) parts.push('ephemeral:True');
    return parts.join(' ');
  }, [text, selectedCharacter, horizontal, vertical, rotation, fontSize, ephemeral]);

  const handleResetOffsets = () => {
    setHorizontal(DEFAULT_HORIZONTAL);
    setVertical(DEFAULT_VERTICAL);
    setRotation(DEFAULT_ROTATION);
    setFontSize(DEFAULT_SIZE);
    setEphemeral(false);
  };

  const handleDownload = async () => {
    if (!selectedCharacter || !text.trim()) return;
    try {
      const response = await fetch('/api/sticker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          characterId: selectedCharacter.id,
          horizontal,
          vertical,
          rotation,
          fontSize,
          record: true,
        }),
      });
      if (!response.ok) return;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${selectedCharacter.name.toLowerCase().replace(/\s+/g, '_')}_sticker.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onStickerGenerated?.();
    } catch {
      // Handled silently if user cancels
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(slashCommandText);
      setCopiedCommand(true);
      window.setTimeout(() => setCopiedCommand(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Controls & Character Pose Picker */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Sticker Parameters</h2>
              <p className="text-sm text-slate-500">
                Configure the exact options used by the Discord <span className="font-mono text-slate-700">/create</span> command.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetOffsets}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          </div>

          <div className="space-y-2">
            <label htmlFor="sticker-text" className="block text-sm font-medium text-slate-700">
              Caption Text
            </label>
            <input
              id="sticker-text"
              type="text"
              maxLength={120}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter sticker caption (e.g. Wonderhoy!)"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="opt-size" className="font-medium text-slate-700">
                  Font Size
                </label>
                <span className="font-mono text-xs text-slate-600 tabular-nums">{fontSize}px</span>
              </div>
              <input
                id="opt-size"
                type="range"
                min={14}
                max={90}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="opt-rotation" className="font-medium text-slate-700">
                  Rotation
                </label>
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {rotation.toFixed(1)}
                </span>
              </div>
              <input
                id="opt-rotation"
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="opt-horizontal" className="font-medium text-slate-700">
                  Horizontal Offset
                </label>
                <span className="font-mono text-xs text-slate-600 tabular-nums">{horizontal}px</span>
              </div>
              <input
                id="opt-horizontal"
                type="range"
                min={0}
                max={296}
                value={horizontal}
                onChange={(e) => setHorizontal(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="opt-vertical" className="font-medium text-slate-700">
                  Vertical Offset
                </label>
                <span className="font-mono text-xs text-slate-600 tabular-nums">{vertical}px</span>
              </div>
              <input
                id="opt-vertical"
                type="range"
                min={20}
                max={240}
                value={vertical}
                onChange={(e) => setVertical(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div>
              <span className="text-sm font-medium text-slate-700">Ephemeral Reply Mode</span>
              <p className="text-xs text-slate-500">
                When enabled in Discord, only the command author sees the reply.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={ephemeral}
              onClick={() => setEphemeral((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 ${
                ephemeral ? 'bg-slate-900' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                  ephemeral ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Character Pose Selection */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Character Pose</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {filteredCharacters.length} of {characters.length} poses shown
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-48">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pose..."
                  aria-label="Search character pose"
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>
              <select
                aria-label="Filter by character"
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="all">All Characters</option>
                {previews.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {filteredCharacters.map((pose) => {
              const active = selectedCharacter?.id === pose.id;
              return (
                <button
                  key={pose.id}
                  type="button"
                  onClick={() => onSelectCharacterId(pose.id)}
                  className={`group flex flex-col items-center p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="w-full aspect-[296/256] flex items-center justify-center overflow-hidden">
                    <img
                      src={`/assets/img/${pose.img}`}
                      alt={pose.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-slate-700 truncate w-full text-center">
                    {pose.name}
                  </span>
                </button>
              );
            })}
          </div>
          {filteredCharacters.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500">
              No character poses match &ldquo;{searchQuery}&rdquo;.
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Live 296x256 Output & Discord Reply Preview */}
      <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Rendered Output</h2>
              <p className="text-xs text-slate-500 font-mono">296 × 256 px · PNG RGBA</p>
            </div>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!previewUrl || Boolean(renderError)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download PNG
            </button>
          </div>

          <div className="checkerboard-surface border border-slate-200 rounded-lg flex items-center justify-center p-6 min-h-[280px]">
            {renderError ? (
              <p className="text-sm text-red-600 text-center">{renderError}</p>
            ) : previewUrl ? (
              <img
                src={previewUrl}
                alt={`Generated sticker for ${selectedCharacter?.name ?? 'character'}`}
                referrerPolicy="no-referrer"
                className={`w-[296px] h-[256px] object-contain transition-opacity duration-150 ${
                  isRendering ? 'opacity-60' : 'opacity-100'
                }`}
              />
            ) : (
              <div className="w-[296px] h-[256px] animate-pulse bg-slate-200/70 rounded" />
            )}
          </div>

          {selectedCharacter && (
            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-3 h-3 rounded-sm border border-slate-300"
                  style={{ backgroundColor: selectedCharacter.color }}
                />
                <span className="font-medium text-slate-700">{selectedCharacter.name}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{selectedCharacter.color}</span>
              </div>
              <span className="font-mono tabular-nums">ID #{selectedCharacter.id}</span>
            </div>
          )}
        </section>

        {/* Discord Slash Command Preview */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">Discord Command Preview</h3>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedCommand ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCommand ? 'Copied' : 'Copy Command'}
            </button>
          </div>

          <div className="bg-[#313338] text-[#DBDEE1] rounded-lg p-4 space-y-3 text-sm">
            <div className="font-mono text-xs text-[#949BA4] break-all">
              {slashCommandText}
            </div>
            <div className="flex items-start gap-3 pt-2 border-t border-white/10">
              <div className="w-8 h-8 rounded-full bg-[#5865F2] flex items-center justify-center text-white text-xs font-semibold shrink-0">
                W
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">Wonderhoy</span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide bg-[#5865F2] text-white px-1.5 py-0.5 rounded">
                    APP
                  </span>
                </div>
                {previewUrl && !renderError && (
                  <img
                    src={previewUrl}
                    alt="Discord sticker reply preview"
                    referrerPolicy="no-referrer"
                    className="w-[222px] h-[192px] object-contain"
                  />
                )}
                {ephemeral && (
                  <p className="text-xs text-[#949BA4]">
                    Only you can see this · Dismiss message
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
