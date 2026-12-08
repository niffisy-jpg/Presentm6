export interface GameConfig {
  stage1Hash: string;
  stage1MorseUnits: number[];
  stage2Hash: string;
  stage2ImageBase64: string;
  stage3Hash: string;
  stage3RewardCipher: string;
  stage4Hash: string;
  stage4RewardCipher: string;
  stage5Hash: string;
  stage5DtmfTones: Array<[number, number]>;
  stage6Hash: string;
  stage6BinaryRows: string[];
  stage7Hash: string;
  stage7Cipher: string;
  stage8Hash: string;
  encryptedVictory: string;
}

export interface VictoryPayload {
  steamKey: string;
  victoryMessage: string;
  senderTag: string;
}

export type StageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type ViewState = StageNumber | 9; // 9 = Victory

export interface GameProgress {
  unlockedStage: ViewState;
  answers: Partial<Record<StageNumber, string>>;
}

declare global {
  interface Window {
    GAME_CONFIG?: GameConfig;
  }
}
