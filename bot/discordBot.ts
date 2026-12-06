import path from 'node:path';
import fs from 'node:fs';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  InteractionContextType,
  MessageFlags,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  Interaction,
  StringSelectMenuInteraction,
} from 'discord.js';
import {
  getAllCharacterPreviews,
  getAllCharacters,
  getCharacter,
  getCharacterPreview,
} from './characters.ts';
import type { CharacterPreviewEntry } from './characters.ts';
import { createSticker } from './stickerRenderer.ts';

export type BotConnectionState = 'unconfigured' | 'connecting' | 'online' | 'serverless' | 'error';

export interface BotActivityEntry {
  id: string;
  timestamp: string;
  source: 'discord' | 'studio';
  command: string;
  summary: string;
}

export interface BotStatusSnapshot {
  state: BotConnectionState;
  mode: 'serverless' | 'gateway' | 'unconfigured';
  tokenConfigured: boolean;
  publicKeyConfigured: boolean;
  botTag: string | null;
  botId: string | null;
  guildCount: number;
  commandsRegistered: number;
  stickersGenerated: number;
  startedAt: string | null;
  errorMessage: string | null;
  inviteUrl: string | null;
  interactionsEndpointUrl: string | null;
  recentActivity: BotActivityEntry[];
}

const IMG_DIR = path.resolve(process.cwd(), 'assets', 'img');

const runtimeState: BotStatusSnapshot = {
  state: 'unconfigured',
  mode: 'unconfigured',
  tokenConfigured: false,
  publicKeyConfigured: false,
  botTag: null,
  botId: null,
  guildCount: 0,
  commandsRegistered: 0,
  stickersGenerated: 0,
  startedAt: null,
  errorMessage: null,
  inviteUrl: null,
  interactionsEndpointUrl: null,
  recentActivity: [],
};

let activeClient: Client | null = null;

export function recordActivity(
  source: 'discord' | 'studio',
  command: string,
  summary: string,
  countSticker = false,
): void {
  if (countSticker) {
    runtimeState.stickersGenerated += 1;
  }
  runtimeState.recentActivity.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    source,
    command,
    summary,
  });
  if (runtimeState.recentActivity.length > 50) {
    runtimeState.recentActivity.length = 50;
  }
}

export function getBotStatus(): BotStatusSnapshot {
  const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, '');
  return {
    ...runtimeState,
    guildCount: activeClient?.isReady() ? activeClient.guilds.cache.size : runtimeState.guildCount,
    interactionsEndpointUrl: appUrl ? `${appUrl}/api/discord/interactions` : '/api/discord/interactions',
    recentActivity: [...runtimeState.recentActivity],
  };
}

function parseHexToInt(hex: string): number {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return 0xff66bb;
  }
  return Number.parseInt(hex.slice(1), 16);
}

function buildCharactersReplyPayload(preview: CharacterPreviewEntry) {
  const previews = getAllCharacterPreviews();

  const embed = new EmbedBuilder()
    .setTitle(preview.name)
    .setColor(parseHexToInt(preview.color))
    .setFooter({ text: 'Made by Ayaka (@cuny.)' });

  const files: AttachmentBuilder[] = [];
  if (preview.localImg) {
    const resolved = path.resolve(IMG_DIR, preview.localImg);
    if (resolved.startsWith(IMG_DIR + path.sep) && fs.existsSync(resolved)) {
      files.push(new AttachmentBuilder(resolved, { name: 'preview.png' }));
      embed.setImage('attachment://preview.png');
    }
  }

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('characters')
    .setPlaceholder('Select a character');

  for (const charPrev of previews) {
    if (charPrev.name === preview.name) {
      continue;
    }
    selectMenu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel(charPrev.name)
        .setValue(charPrev.id)
        .setDescription(charPrev.name_jp),
    );
  }

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu);

  return {
    embeds: [embed],
    components: [row],
    files,
  };
}

export function buildSlashCommandDefinitions() {
  const contexts = [
    InteractionContextType.Guild,
    InteractionContextType.BotDM,
    InteractionContextType.PrivateChannel,
  ];

  const createCmd = new SlashCommandBuilder()
    .setName('create')
    .setDescription('Create a new sticker ✨')
    .setContexts(contexts)
    .addStringOption((opt) =>
      opt.setName('text').setDescription('The text in the sticker').setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName('character')
        .setDescription('The character to use')
        .setRequired(true)
        .setAutocomplete(true),
    )
    .addIntegerOption((opt) =>
      opt.setName('horizontal').setDescription('Text horizontal offset').setRequired(false),
    )
    .addIntegerOption((opt) =>
      opt.setName('vertical').setDescription('Text vertical offset').setRequired(false),
    )
    .addNumberOption((opt) =>
      opt.setName('rotation').setDescription('Text rotation').setRequired(false),
    )
    .addIntegerOption((opt) =>
      opt.setName('size').setDescription('Text size').setRequired(false),
    )
    .addBooleanOption((opt) =>
      opt
        .setName('ephemeral')
        .setDescription('Whether to send the sticker as ephemeral (only you can see it)')
        .setRequired(false),
    );

  const charactersCmd = new SlashCommandBuilder()
    .setName('characters')
    .setDescription('Display all available characters')
    .setContexts(contexts);

  const codeCmd = new SlashCommandBuilder()
    .setName('code')
    .setDescription('Get link to the source code')
    .setContexts(contexts);

  const supportCmd = new SlashCommandBuilder()
    .setName('support')
    .setDescription('Get the support server invite')
    .setContexts(contexts);

  return [
    createCmd.toJSON(),
    charactersCmd.toJSON(),
    codeCmd.toJSON(),
    supportCmd.toJSON(),
  ];
}

async function handleAutocomplete(interaction: AutocompleteInteraction): Promise<void> {
  const focused = interaction.options.getFocused(true);
  if (focused.name !== 'character') {
    await interaction.respond([]);
    return;
  }

  const query = String(focused.value || '').toLowerCase();
  const allChars = getAllCharacters();
  const matches: { name: string; value: string }[] = [];

  for (const ch of allChars) {
    if (matches.length >= 25) {
      break;
    }
    if (!query || ch.name.toLowerCase().includes(query)) {
      matches.push({
        name: ch.name,
        value: String(ch.id),
      });
    }
  }

  await interaction.respond(matches);
}

async function handleChatCommand(interaction: ChatInputCommandInteraction): Promise<void> {
  const { commandName } = interaction;

  if (commandName === 'create') {
    const text = interaction.options.getString('text', true);
    const charRaw = interaction.options.getString('character', true);
    const characterId = Number.parseInt(charRaw, 10);
    const horizontal = interaction.options.getInteger('horizontal') ?? undefined;
    const vertical = interaction.options.getInteger('vertical') ?? undefined;
    const rotation = interaction.options.getNumber('rotation') ?? undefined;
    const fontSize = interaction.options.getInteger('size') ?? undefined;
    const ephemeral = interaction.options.getBoolean('ephemeral') ?? false;

    const character = getCharacter(characterId);
    if (!character) {
      await interaction.reply({
        content: 'Selected character was not found. Please pick a character from the autocomplete list.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({
      flags: ephemeral ? MessageFlags.Ephemeral : undefined,
    });

    const pngBuffer = await createSticker(text, characterId, {
      horizontal,
      vertical,
      rotation,
      fontSize,
    });

    const attachment = new AttachmentBuilder(pngBuffer, { name: 'sticker.png' });
    await interaction.editReply({ files: [attachment] });

    recordActivity(
      'discord',
      '/create',
      `${character.name} · "${text.slice(0, 32)}"`,
      true,
    );
    return;
  }

  if (commandName === 'characters') {
    const previews = getAllCharacterPreviews();
    const payload = buildCharactersReplyPayload(previews[0]);
    await interaction.reply({
      ...payload,
      flags: MessageFlags.Ephemeral,
    });
    recordActivity('discord', '/characters', `Displayed ${previews[0].name}`);
    return;
  }

  if (commandName === 'code') {
    await interaction.reply({
      content:
        'The source code of the bot is available on GitHub: https://github.com/TheOriginalAyaka/wonderhoy-bot',
      flags: MessageFlags.Ephemeral,
    });
    recordActivity('discord', '/code', 'Sent source repository link');
    return;
  }

  if (commandName === 'support') {
    await interaction.reply({
      content: 'Join our support server for more help!\nhttps://discord.gg/PAxxFUsNdc',
      flags: MessageFlags.Ephemeral,
    });
    recordActivity('discord', '/support', 'Sent support invite');
  }
}

async function handleSelectMenu(interaction: StringSelectMenuInteraction): Promise<void> {
  if (interaction.customId !== 'characters') {
    return;
  }
  const selectedId = interaction.values[0];
  if (!selectedId) {
    return;
  }
  const preview = getCharacterPreview(selectedId);
  if (!preview) {
    return;
  }

  const payload = buildCharactersReplyPayload(preview);
  await interaction.update(payload);
  recordActivity('discord', '/characters', `Switched preview to ${preview.name}`);
}

export async function syncSlashCommandsRest(): Promise<{ ok: boolean; count: number; error?: string }> {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) {
    return { ok: false, count: 0, error: 'DISCORD_TOKEN is not configured' };
  }

  try {
    const rest = new REST({ version: '10' }).setToken(token);
    const appInfo = (await rest.get(Routes.oauth2CurrentApplication())) as {
      id: string;
      name?: string;
      bot?: { username?: string; discriminator?: string };
    };
    const appId = appInfo.id;
    const body = buildSlashCommandDefinitions();
    await rest.put(Routes.applicationCommands(appId), { body });

    runtimeState.botId = appId;
    if (appInfo.bot?.username) {
      const disc = appInfo.bot.discriminator && appInfo.bot.discriminator !== '0'
        ? `#${appInfo.bot.discriminator}`
        : '';
      runtimeState.botTag = `${appInfo.bot.username}${disc}`;
    } else if (appInfo.name) {
      runtimeState.botTag = appInfo.name;
    }
    runtimeState.commandsRegistered = body.length;
    runtimeState.inviteUrl = `https://discord.com/oauth2/authorize?client_id=${appId}&permissions=2147518464&integration_type=0&scope=bot+applications.commands`;
    runtimeState.errorMessage = null;
    return { ok: true, count: body.length };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to sync slash commands via REST';
    runtimeState.errorMessage = msg;
    return { ok: false, count: 0, error: msg };
  }
}

export async function startDiscordBot(): Promise<void> {
  const token = process.env.DISCORD_TOKEN?.trim();
  const publicKey = process.env.DISCORD_PUBLIC_KEY?.trim();

  runtimeState.tokenConfigured = Boolean(token);
  runtimeState.publicKeyConfigured = Boolean(publicKey);

  // Serverless HTTP Interactions Mode (preferred when DISCORD_PUBLIC_KEY is set)
  if (publicKey) {
    runtimeState.mode = 'serverless';
    runtimeState.state = 'serverless';
    runtimeState.startedAt = new Date().toISOString();
    runtimeState.errorMessage = null;

    if (token) {
      const sync = await syncSlashCommandsRest();
      if (sync.ok) {
        recordActivity('discord', 'ready', `Serverless mode active · synced ${sync.count} global commands`);
        console.log(`[Wonderhoy Serverless] HTTP Interactions ready (${sync.count} commands synced)`);
      } else {
        console.error('[Wonderhoy Serverless] REST sync warning:', sync.error);
      }
    } else {
      recordActivity('discord', 'ready', 'Serverless HTTP Interactions endpoint ready');
    }
    return;
  }

  if (!token) {
    runtimeState.mode = 'unconfigured';
    runtimeState.state = 'unconfigured';
    runtimeState.errorMessage = null;
    return;
  }

  // Gateway WebSocket fallback when only DISCORD_TOKEN is set
  runtimeState.mode = 'gateway';
  runtimeState.state = 'connecting';
  runtimeState.errorMessage = null;

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });
  activeClient = client;

  client.once(Events.ClientReady, async (readyClient) => {
    runtimeState.state = 'online';
    runtimeState.botTag = readyClient.user.tag;
    runtimeState.botId = readyClient.user.id;
    runtimeState.guildCount = readyClient.guilds.cache.size;
    runtimeState.startedAt = new Date().toISOString();
    runtimeState.inviteUrl = `https://discord.com/oauth2/authorize?client_id=${readyClient.user.id}&permissions=2147518464&integration_type=0&scope=bot+applications.commands`;

    try {
      const rest = new REST({ version: '10' }).setToken(token);
      const body = buildSlashCommandDefinitions();
      await rest.put(Routes.applicationCommands(readyClient.user.id), { body });
      runtimeState.commandsRegistered = body.length;
      recordActivity('discord', 'ready', `Registered ${body.length} global slash commands`);
      console.log(`[Wonderhoy Bot] Logged in as ${readyClient.user.tag} (${body.length} commands registered)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to register slash commands';
      runtimeState.errorMessage = msg;
      console.error('[Wonderhoy Bot] Command registration error:', msg);
    }
  });

  client.on(Events.InteractionCreate, async (interaction: Interaction) => {
    try {
      if (interaction.isAutocomplete()) {
        await handleAutocomplete(interaction);
      } else if (interaction.isChatInputCommand()) {
        await handleChatCommand(interaction);
      } else if (interaction.isStringSelectMenu()) {
        await handleSelectMenu(interaction);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Interaction error';
      console.error('[Wonderhoy Bot] Interaction failure:', msg);
    }
  });

  client.on(Events.Error, (err) => {
    runtimeState.errorMessage = err.message;
    console.error('[Wonderhoy Bot] Client error:', err.message);
  });

  try {
    await client.login(token);
  } catch (err) {
    runtimeState.state = 'error';
    runtimeState.errorMessage =
      err instanceof Error ? err.message : 'Failed to authenticate with Discord';
    console.error('[Wonderhoy Bot] Login failed:', runtimeState.errorMessage);
  }
}
