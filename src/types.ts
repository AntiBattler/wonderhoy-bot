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
