export type StageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type ViewState = StageNumber | 11; // 11 = Victory
export type AssistTier = 0 | 1 | 2 | 3 | 4 | 5;

export const TOTAL_STAGES = 10;
export const VICTORY_VIEW: ViewState = 11;

export type StageTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export interface GameConfig {
  stageHashes: StageTuple;
  stageRewardCiphers: StageTuple;
  encryptedVictory: string;
}

export interface VictoryPayload {
  steamKey: string;
  victoryMessage: string;
  senderTag: string;
}

export interface GameProgress {
  unlockedStage: ViewState;
  answers: Partial<Record<StageNumber, string>>;
  assistsUsed?: Partial<Record<StageNumber, AssistTier>>;
}

export interface SaveFilePayload {
  app: 'game-outside-game';
  version: 3;
  savedAt: string;
  unlockedStage: ViewState;
  answers: Partial<Record<StageNumber, string>>;
  assistsUsed?: Partial<Record<StageNumber, AssistTier>>;
  checksum: string;
}

declare global {
  interface Window {
    GAME_CONFIG?: GameConfig;
  }
}
