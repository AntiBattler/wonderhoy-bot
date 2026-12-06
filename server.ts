import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import type { Request, Response } from 'express';
import { getAllCharacterPreviews, getAllCharacters, getCharacter } from './bot/characters.ts';
import { createSticker } from './bot/stickerRenderer.ts';
import {
  getBotStatus,
  recordActivity,
  startDiscordBot,
  syncSlashCommandsRest,
} from './bot/discordBot.ts';
import { handleDiscordHttpInteraction } from './bot/interactionsHandler.ts';

const PORT = 3000;
const ASSETS_IMG_DIR = path.resolve(process.cwd(), 'assets', 'img');
const DIST_DIR = path.resolve(process.cwd(), 'dist');

async function bootstrap(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Discord HTTP Interactions endpoint MUST capture unparsed raw bytes for Ed25519 verification
  app.post(
    '/api/discord/interactions',
    express.raw({ type: '*/*', limit: '1mb' }),
    (req: Request, res: Response) => {
      void handleDiscordHttpInteraction(req, res);
    },
  );

  app.use(express.json({ limit: '64kb' }));

  // Serve character pose PNGs from assets/img
  app.use(
    '/assets/img',
    express.static(ASSETS_IMG_DIR, {
      maxAge: '1d',
      fallthrough: true,
    }),
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/bot/status', (_req: Request, res: Response) => {
    res.json(getBotStatus());
  });

  app.post('/api/bot/sync-commands', async (_req: Request, res: Response) => {
    const result = await syncSlashCommandsRest();
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/characters', (_req: Request, res: Response) => {
    res.json({
      characters: getAllCharacters(),
      previews: getAllCharacterPreviews(),
    });
  });

  app.post('/api/sticker', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text : '';
      const characterId =
        typeof body.characterId === 'number'
          ? body.characterId
          : Number.parseInt(String(body.characterId ?? ''), 10);

      if (!text.trim() || text.length > 120) {
        res.status(400).json({ error: 'Text must be between 1 and 120 characters.' });
        return;
      }

      if (!Number.isInteger(characterId) || characterId <= 0) {
        res.status(400).json({ error: 'Valid characterId is required.' });
        return;
      }

      const character = getCharacter(characterId);
      if (!character) {
        res.status(404).json({ error: 'Character not found.' });
        return;
      }

      const parseOptNum = (val: unknown): number | undefined => {
        if (val === undefined || val === null || val === '') return undefined;
        const n = typeof val === 'number' ? val : Number(val);
        return Number.isFinite(n) ? n : undefined;
      };

      const png = await createSticker(text, characterId, {
        horizontal: parseOptNum(body.horizontal),
        vertical: parseOptNum(body.vertical),
        rotation: parseOptNum(body.rotation),
        fontSize: parseOptNum(body.fontSize),
      });

      if (body.record === true) {
        recordActivity('studio', '/create', `${character.name} · "${text.slice(0, 32)}"`, true);
      }

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', 'inline; filename="sticker.png"');
      res.send(png);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sticker generation failed';
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Listening on http://0.0.0.0:${PORT}`);
    void startDiscordBot();
  });
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
