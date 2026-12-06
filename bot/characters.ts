import fs from 'node:fs';
import path from 'node:path';

export interface CharacterEntry {
  id: number;
  name: string;
  character: string;
  img: string;
  color: string;
}

export interface CharacterPreviewEntry {
  id: string;
  name: string;
  name_jp: string;
  color: string;
  img: string;
  emoji: string;
  localImg: string;
}

const ASSETS_DIR = path.resolve(process.cwd(), 'assets');

let cachedCharacters: CharacterEntry[] | null = null;
let cachedPreviews: CharacterPreviewEntry[] | null = null;

export function getAllCharacters(): CharacterEntry[] {
  if (cachedCharacters) {
    return cachedCharacters;
  }
  const filePath = path.join(ASSETS_DIR, 'characters.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as CharacterEntry[];
  cachedCharacters = parsed;
  return cachedCharacters;
}

export function getAllCharacterPreviews(): CharacterPreviewEntry[] {
  if (cachedPreviews) {
    return cachedPreviews;
  }
  const filePath = path.join(ASSETS_DIR, 'characters_prev.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as Omit<CharacterPreviewEntry, 'localImg'>[];
  const allChars = getAllCharacters();

  cachedPreviews = parsed.map((prev) => {
    const firstPose = allChars.find(
      (c) => c.character.toLowerCase() === prev.id.toLowerCase(),
    );
    return {
      ...prev,
      localImg: firstPose ? firstPose.img : '',
    };
  });
  return cachedPreviews;
}

export function getCharacter(id: number): CharacterEntry | undefined {
  return getAllCharacters().find((c) => c.id === id);
}

export function getCharacterPreview(id: string): CharacterPreviewEntry | undefined {
  return getAllCharacterPreviews().find(
    (c) => c.id.toLowerCase() === id.toLowerCase(),
  );
}
