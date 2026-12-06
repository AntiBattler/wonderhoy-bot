import path from 'node:path';
import fs from 'node:fs';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { getCharacter } from './characters.ts';

export interface StickerOptions {
  fontSize?: number;
  horizontal?: number;
  vertical?: number;
  rotation?: number;
}

const ASSETS_DIR = path.resolve(process.cwd(), 'assets');
const IMG_DIR = path.resolve(ASSETS_DIR, 'img');
const FONT_PATH = path.resolve(ASSETS_DIR, 'font.ttf');
const FONT_FAMILY = 'WonderhoyStickerFont';

export const STICKER_WIDTH = 296;
export const STICKER_HEIGHT = 256;

let fontRegistered = false;

function ensureFontRegistered(): void {
  if (fontRegistered) {
    return;
  }
  if (!fs.existsSync(FONT_PATH)) {
    throw new Error('Sticker font file assets/font.ttf is missing');
  }
  GlobalFonts.registerFromPath(FONT_PATH, FONT_FAMILY);
  fontRegistered = true;
}

function normalizeHexColor(hex: string | undefined): string {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return '#000000';
  }
  return hex;
}

function splitWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

export async function createSticker(
  text: string,
  characterId: number,
  options: StickerOptions = {},
): Promise<Buffer> {
  if (!text || !text.trim()) {
    throw new Error('Sticker text cannot be empty');
  }
  if (!Number.isFinite(characterId) || characterId <= 0) {
    throw new Error('Invalid character ID');
  }

  const character = getCharacter(characterId);
  if (!character) {
    throw new Error(`Character #${characterId} not found`);
  }

  const resolvedImgPath = path.resolve(IMG_DIR, character.img);
  if (!resolvedImgPath.startsWith(IMG_DIR + path.sep)) {
    throw new Error('Invalid character image path');
  }

  ensureFontRegistered();

  const srcImage = await loadImage(resolvedImgPath);
  const canvas = createCanvas(STICKER_WIDTH, STICKER_HEIGHT);
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, STICKER_WIDTH, STICKER_HEIGHT);

  const hRatio = STICKER_WIDTH / srcImage.width;
  const vRatio = STICKER_HEIGHT / srcImage.height;
  const ratio = Math.min(hRatio, vRatio);
  const drawW = srcImage.width * ratio;
  const drawH = srcImage.height * ratio;
  const shiftX = (STICKER_WIDTH - drawW) * 0.5;
  const shiftY = (STICKER_HEIGHT - drawH) * 0.5;

  ctx.drawImage(srcImage, shiftX, shiftY, drawW, drawH);

  let fontSize =
    typeof options.fontSize === 'number' && Number.isFinite(options.fontSize)
      ? Math.max(8, Math.min(160, Math.round(options.fontSize)))
      : 45;
  const textX =
    typeof options.horizontal === 'number' && Number.isFinite(options.horizontal)
      ? Math.round(options.horizontal)
      : Math.floor(STICKER_WIDTH / 2);
  const textY =
    typeof options.vertical === 'number' && Number.isFinite(options.vertical)
      ? Math.round(options.vertical)
      : 55;
  const rotation =
    (typeof options.rotation === 'number' && Number.isFinite(options.rotation)
      ? options.rotation
      : -1.0) / 10.0;

  const setFont = (size: number) => {
    ctx.font = `${size}px "${FONT_FAMILY}"`;
  };

  setFont(fontSize);

  const measureLineGap = (size: number): number => {
    const sample = ctx.measureText('Ag');
    const ascent = sample.fontBoundingBoxAscent || size * 0.85;
    const descent = sample.fontBoundingBoxDescent || size * 0.25;
    return Math.ceil(ascent + descent);
  };

  let lineGap = measureLineGap(fontSize);
  const textStr = text;
  const fullWidth = ctx.measureText(textStr).width;
  const lines: string[] = [];

  if (fullWidth > STICKER_WIDTH) {
    const words = splitWords(textStr);
    if (words.length === 0) {
      lines.push(textStr);
    } else {
      let currentLine = '';
      for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width <= STICKER_WIDTH) {
          currentLine = testLine;
        } else {
          if (currentLine) {
            lines.push(currentLine);
          }
          currentLine = word;
        }
      }
      if (currentLine) {
        lines.push(currentLine);
      }
    }

    let widestPx = 0;
    for (const line of lines) {
      widestPx = Math.max(widestPx, Math.ceil(ctx.measureText(line).width));
    }

    if (widestPx > STICKER_WIDTH) {
      fontSize = Math.max(8, Math.floor((fontSize * STICKER_WIDTH) / widestPx));
      setFont(fontSize);
      lineGap = measureLineGap(fontSize);
    }
  } else {
    lines.push(textStr);
  }

  ctx.save();
  ctx.translate(textX, textY);
  ctx.rotate(rotation);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = normalizeHexColor(character.color);

  for (let i = 0; i < lines.length; i++) {
    const yOffset = i * lineGap;
    ctx.strokeText(lines[i], 0, yOffset);
    ctx.fillText(lines[i], 0, yOffset);
  }

  ctx.restore();

  return canvas.toBuffer('image/png');
}
