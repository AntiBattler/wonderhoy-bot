# Wonderhoy Bot Studio

A TypeScript / Node.js Discord bot and interactive web sticker studio for generating custom **Project SEKAI: Colorful Stage!** character stickers, ported from [TheOriginalAyaka/wonderhoy-bot](https://github.com/TheOriginalAyaka/wonderhoy-bot) with support for **serverless Discord HTTP Interactions** and a live browser preview studio.

---

## Features

- **Exact Sticker Renderer (`296 × 256` RGBA PNG):** Powered by `@napi-rs/canvas` using the original `assets/font.ttf` and all **364 character poses** across **26 characters**, including word wrapping, automatic font-size shrinking, white stroke outlining, character theme colors, rotation, and X/Y offsets.
- **Dual Discord Runtime Modes:**
  - **Serverless HTTP Interactions (`POST /api/discord/interactions`):** Verifies Ed25519 signatures via Node's built-in `node:crypto` and responds over HTTPS with `multipart/form-data` attachments—no persistent WebSocket required.
  - **Gateway Fallback (`discord.js`):** Automatically connects over Discord's Gateway WebSocket when only `DISCORD_TOKEN` is configured.
- **Interactive Web Studio:** Live browser preview of `/create` with pose search, character group filters, offset/rotation/size sliders, Discord reply simulation, PNG download, and a full 26-character directory.

---

## Slash Commands

All commands work in **Guilds**, **Bot DMs**, and **Private Channels**:

| Command | Description | Options |
| :--- | :--- | :--- |
| `/create` | Generate a custom character sticker | `text` *(required)*, `character` *(required, autocomplete)*, `horizontal`, `vertical`, `rotation`, `size`, `ephemeral` |
| `/characters` | Browse all 26 characters with an interactive select menu | — |
| `/code` | Reply ephemerally with the source code repository link | — |
| `/support` | Reply ephemerally with the support server invite link | — |

---

## Quick Start (Local Development)

### 1. Install Dependencies

Requires **Node.js 22+**.

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and add your credentials from the [Discord Developer Portal](https://discord.com/developers/applications):

```env
# Required to register slash commands and/or run Gateway mode
DISCORD_TOKEN="your_discord_bot_token"

# Required for Serverless HTTP Interactions (General Information -> Public Key)
DISCORD_PUBLIC_KEY="your_discord_public_key"

# Optional public base URL used by the UI to display your interactions endpoint
APP_URL="http://localhost:3000"
```

### 3. Run the App

```bash
# Development (Express + Vite + Bot)
npm run dev

# Production build & start
npm run build
NODE_ENV=production npm start
```

Open `http://localhost:3000` to use the Sticker Studio, browse characters, and inspect bot runtime status.

---

## Serverless Setup (Discord HTTP Interactions)

When `DISCORD_PUBLIC_KEY` is set, the server runs in **Serverless Mode** and skips opening a persistent Gateway WebSocket:

1. Deploy the app to a public HTTPS host (e.g., Google Cloud Run with unauthenticated invocations enabled).
2. Add `DISCORD_TOKEN` and `DISCORD_PUBLIC_KEY` to your host's environment secrets.
3. Run `POST /api/bot/sync-commands` (or click **Sync Slash Commands** in the **Commands** tab) to register global commands via Discord's REST API.
4. In **Discord Developer Portal → General Information → Interactions Endpoint URL**, paste:
   ```text
   https://<your-host>/api/discord/interactions
   ```
5. Click **Save Changes**. Discord will send a signed `PING` request to verify your endpoint.

---

## Project Structure

```text
├── assets/                 # Character JSON metadata, font.ttf, and 364 pose PNGs
├── bot/
│   ├── characters.ts       # Loader for characters.json & characters_prev.json
│   ├── stickerRenderer.ts  # 296x256 PNG canvas renderer (@napi-rs/canvas)
│   ├── interactionsHandler.ts # Ed25519-verified HTTP Interactions handler
│   └── discordBot.ts       # Serverless REST sync & Gateway fallback client
├── src/                    # React + Tailwind CSS Sticker Studio frontend
├── server.ts               # Express server (port 3000) & API routes
└── .env.example            # Environment variable template
```

---

## Credits

- Original C++ bot, sticker metadata, and font packaging by **[TheOriginalAyaka/wonderhoy-bot](https://github.com/TheOriginalAyaka/wonderhoy-bot)** & **[sekai-stickers](https://github.com/TheOriginalAyaka/sekai-stickers)**.
- Project SEKAI character stickers originally sourced from Reddit and cropped by **Modder4869**.
