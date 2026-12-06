import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import {
  getAllCharacterPreviews,
  getAllCharacters,
  getCharacter,
  getCharacterPreview,
} from './characters.ts';
import type { CharacterPreviewEntry } from './characters.ts';
import { createSticker } from './stickerRenderer.ts';
import { recordActivity } from './discordBot.ts';

const IMG_DIR = path.resolve(process.cwd(), 'assets', 'img');
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const EPHEMERAL_FLAG = 64;

interface DiscordOption {
  name: string;
  type: number;
  value?: string | number | boolean;
  focused?: boolean;
}

interface DiscordInteractionPayload {
  type: number;
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    options?: DiscordOption[];
  };
}

let cachedPubKeyHex = '';
let cachedPubKeyObj: crypto.KeyObject | null = null;

function getPublicKeyObject(hexKey: string): crypto.KeyObject {
  if (cachedPubKeyObj && cachedPubKeyHex === hexKey) {
    return cachedPubKeyObj;
  }
  const rawKey = Buffer.from(hexKey, 'hex');
  if (rawKey.length !== 32) {
    throw new Error('DISCORD_PUBLIC_KEY must be a 64-character hex Ed25519 public key');
  }
  const spki = Buffer.concat([ED25519_SPKI_PREFIX, rawKey]);
  cachedPubKeyObj = crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
  cachedPubKeyHex = hexKey;
  return cachedPubKeyObj;
}

export function verifyDiscordSignature(
  rawBody: Buffer,
  signatureHex: string,
  timestamp: string,
  publicKeyHex: string,
): boolean {
  if (!signatureHex || !timestamp || !publicKeyHex) {
    return false;
  }
  if (!/^[0-9a-fA-F]{128}$/.test(signatureHex) || !/^[0-9a-fA-F]{64}$/.test(publicKeyHex)) {
    return false;
  }
  try {
    const keyObj = getPublicKeyObject(publicKeyHex);
    const message = Buffer.concat([Buffer.from(timestamp, 'utf8'), rawBody]);
    const signature = Buffer.from(signatureHex, 'hex');
    return crypto.verify(null, message, keyObj, signature);
  } catch {
    return false;
  }
}

function parseHexToInt(hex: string): number {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return 0xff66bb;
  }
  return Number.parseInt(hex.slice(1), 16);
}

async function sendMultipartInteractionResponse(
  res: Response,
  payloadJson: Record<string, unknown>,
  fileBuffer: Buffer,
  filename: string,
): Promise<void> {
  const form = new FormData();
  form.append('payload_json', JSON.stringify(payloadJson));
  form.append('files[0]', new Blob([new Uint8Array(fileBuffer)], { type: 'image/png' }), filename);

  const synthetic = new Response(form);
  const contentType = synthetic.headers.get('content-type');
  const bodyBuffer = Buffer.from(await synthetic.arrayBuffer());

  if (contentType) {
    res.setHeader('Content-Type', contentType);
  }
  res.status(200).send(bodyBuffer);
}

function buildCharactersJsonPayload(
  responseType: 4 | 7,
  preview: CharacterPreviewEntry,
): { payload: Record<string, unknown>; fileBuffer: Buffer | null } {
  const previews = getAllCharacterPreviews();

  let fileBuffer: Buffer | null = null;
  if (preview.localImg) {
    const resolved = path.resolve(IMG_DIR, preview.localImg);
    if (resolved.startsWith(IMG_DIR + path.sep) && fs.existsSync(resolved)) {
      fileBuffer = fs.readFileSync(resolved);
    }
  }

  const embed: Record<string, unknown> = {
    title: preview.name,
    color: parseHexToInt(preview.color),
    footer: { text: 'Made by Ayaka (@cuny.)' },
  };
  if (fileBuffer) {
    embed.image = { url: 'attachment://preview.png' };
  }

  const selectOptions = previews
    .filter((p) => p.name !== preview.name)
    .map((p) => ({
      label: p.name,
      value: p.id,
      description: p.name_jp,
    }));

  const data: Record<string, unknown> = {
    flags: EPHEMERAL_FLAG,
    embeds: [embed],
    components: [
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: 'characters',
            placeholder: 'Select a character',
            options: selectOptions,
          },
        ],
      },
    ],
  };

  if (fileBuffer) {
    data.attachments = [{ id: 0, filename: 'preview.png' }];
  }

  return {
    payload: { type: responseType, data },
    fileBuffer,
  };
}

function getOptionValue<T extends string | number | boolean>(
  options: DiscordOption[] | undefined,
  name: string,
): T | undefined {
  const found = options?.find((opt) => opt.name === name);
  return found?.value as T | undefined;
}

export async function handleDiscordHttpInteraction(req: Request, res: Response): Promise<void> {
  const publicKey = process.env.DISCORD_PUBLIC_KEY?.trim() ?? '';
  if (!publicKey) {
    res.status(503).json({ error: 'DISCORD_PUBLIC_KEY is not configured on the server.' });
    return;
  }

  const signature = req.get('X-Signature-Ed25519') ?? '';
  const timestamp = req.get('X-Signature-Timestamp') ?? '';
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

  if (!verifyDiscordSignature(rawBody, signature, timestamp, publicKey)) {
    res.status(401).send('Invalid request signature');
    return;
  }

  let interaction: DiscordInteractionPayload;
  try {
    interaction = JSON.parse(rawBody.toString('utf8')) as DiscordInteractionPayload;
  } catch {
    res.status(400).send('Invalid JSON payload');
    return;
  }

  // Type 1: PING
  if (interaction.type === 1) {
    res.status(200).json({ type: 1 });
    return;
  }

  // Type 4: APPLICATION_COMMAND_AUTOCOMPLETE
  if (interaction.type === 4) {
    const focused = interaction.data?.options?.find((opt) => opt.focused);
    if (!focused || focused.name !== 'character') {
      res.status(200).json({ type: 8, data: { choices: [] } });
      return;
    }

    const query = String(focused.value ?? '').toLowerCase();
    const allChars = getAllCharacters();
    const choices: { name: string; value: string }[] = [];

    for (const ch of allChars) {
      if (choices.length >= 25) break;
      if (!query || ch.name.toLowerCase().includes(query)) {
        choices.push({ name: ch.name, value: String(ch.id) });
      }
    }

    res.status(200).json({ type: 8, data: { choices } });
    return;
  }

  // Type 2: APPLICATION_COMMAND
  if (interaction.type === 2) {
    const commandName = interaction.data?.name;
    const options = interaction.data?.options;

    if (commandName === 'create') {
      const text = String(getOptionValue<string>(options, 'text') ?? '');
      const charRaw = String(getOptionValue<string>(options, 'character') ?? '');
      const characterId = Number.parseInt(charRaw, 10);
      const horizontal = getOptionValue<number>(options, 'horizontal');
      const vertical = getOptionValue<number>(options, 'vertical');
      const rotation = getOptionValue<number>(options, 'rotation');
      const fontSize = getOptionValue<number>(options, 'size');
      const ephemeral = Boolean(getOptionValue<boolean>(options, 'ephemeral'));

      const character = getCharacter(characterId);
      if (!character || !text.trim()) {
        res.status(200).json({
          type: 4,
          data: {
            content: 'Selected character was not found. Pick one from the autocomplete list.',
            flags: EPHEMERAL_FLAG,
          },
        });
        return;
      }

      const pngBuffer = await createSticker(text, characterId, {
        horizontal,
        vertical,
        rotation,
        fontSize,
      });

      await sendMultipartInteractionResponse(
        res,
        {
          type: 4,
          data: {
            flags: ephemeral ? EPHEMERAL_FLAG : 0,
            attachments: [{ id: 0, filename: 'sticker.png' }],
          },
        },
        pngBuffer,
        'sticker.png',
      );

      recordActivity('discord', '/create', `${character.name} · "${text.slice(0, 32)}"`, true);
      return;
    }

    if (commandName === 'characters') {
      const previews = getAllCharacterPreviews();
      const { payload, fileBuffer } = buildCharactersJsonPayload(4, previews[0]);

      if (fileBuffer) {
        await sendMultipartInteractionResponse(res, payload, fileBuffer, 'preview.png');
      } else {
        res.status(200).json(payload);
      }

      recordActivity('discord', '/characters', `Displayed ${previews[0].name}`);
      return;
    }

    if (commandName === 'code') {
      res.status(200).json({
        type: 4,
        data: {
          content:
            'The source code of the bot is available on GitHub: https://github.com/TheOriginalAyaka/wonderhoy-bot',
          flags: EPHEMERAL_FLAG,
        },
      });
      recordActivity('discord', '/code', 'Sent source repository link');
      return;
    }

    if (commandName === 'support') {
      res.status(200).json({
        type: 4,
        data: {
          content: 'Join our support server for more help!\nhttps://discord.gg/PAxxFUsNdc',
          flags: EPHEMERAL_FLAG,
        },
      });
      recordActivity('discord', '/support', 'Sent support invite');
      return;
    }
  }

  // Type 3: MESSAGE_COMPONENT
  if (interaction.type === 3 && interaction.data?.custom_id === 'characters') {
    const selectedId = interaction.data.values?.[0];
    if (!selectedId) {
      res.status(400).send('Missing selection');
      return;
    }
    const preview = getCharacterPreview(selectedId);
    if (!preview) {
      res.status(404).send('Character preview not found');
      return;
    }

    const { payload, fileBuffer } = buildCharactersJsonPayload(7, preview);
    if (fileBuffer) {
      await sendMultipartInteractionResponse(res, payload, fileBuffer, 'preview.png');
    } else {
      res.status(200).json(payload);
    }

    recordActivity('discord', '/characters', `Switched preview to ${preview.name}`);
    return;
  }

  res.status(400).send('Unsupported interaction');
}
