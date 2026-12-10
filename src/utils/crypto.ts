import CryptoJS from 'crypto-js';
import {
  TOTAL_STAGES,
  VICTORY_VIEW,
  type GameConfig,
  type GameProgress,
  type SaveFilePayload,
  type StageNumber,
  type StageTuple,
  type VictoryPayload,
  type ViewState,
} from '../types';

const STAGE1_REWARD_KEY = 'GAME_OUTSIDE_STAGE_1_KEY';
const SAVE_INTEGRITY_SALT = 'GOG_SAVE_SALT_V3';

export function normalizeAnswer(input: string): string {
  return input.trim().toUpperCase();
}

export function hashAnswer(input: string): string {
  return CryptoJS.SHA256(normalizeAnswer(input)).toString(CryptoJS.enc.Hex);
}

export function verifyAnswer(input: string, expectedHash: string): boolean {
  if (!input.trim() || !expectedHash) return false;
  return hashAnswer(input) === expectedHash.trim().toLowerCase();
}

export function validateStageCode(input: string): boolean {
  const clean = normalizeAnswer(input);
  return /^[A-Z0-9-]{3,24}$/.test(clean);
}

export function encryptTextWithChain(
  secretText: string,
  priorAnswers: string[],
): string {
  const key = priorAnswers.length
    ? priorAnswers.map(normalizeAnswer).join('')
    : STAGE1_REWARD_KEY;
  return CryptoJS.AES.encrypt(normalizeAnswer(secretText), key).toString();
}

export function decryptTextWithChain(
  ciphertext: string,
  priorAnswers: string[],
): string {
  try {
    const key = priorAnswers.length
      ? priorAnswers.map(normalizeAnswer).join('')
      : STAGE1_REWARD_KEY;
    if (!key || !ciphertext) return '';
    const bytes = CryptoJS.AES.decrypt(ciphertext, key);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch {
    return '';
  }
}

export function encryptVictoryPayload(
  payload: VictoryPayload,
  answers: StageTuple,
): string {
  const combinedKey = answers.map(normalizeAnswer).join('');
  return CryptoJS.AES.encrypt(JSON.stringify(payload), combinedKey).toString();
}

export function decryptVictoryPayload(
  ciphertext: string,
  answers: StageTuple,
): VictoryPayload | null {
  try {
    const combinedKey = answers.map(normalizeAnswer).join('');
    if (!combinedKey || !ciphertext) return null;
    const bytes = CryptoJS.AES.decrypt(ciphertext, combinedKey);
    const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
    if (!decryptedText) return null;
    const parsed = JSON.parse(decryptedText) as VictoryPayload;
    if (!parsed.steamKey || !parsed.victoryMessage) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function generateGameConfigFromCodes(
  codes: StageTuple,
  payload: VictoryPayload,
): GameConfig {
  const cleanCodes = codes.map(normalizeAnswer) as StageTuple;
  const stageHashes = cleanCodes.map((c) => hashAnswer(c)) as StageTuple;
  const stageRewardCiphers = cleanCodes.map((code, idx) =>
    encryptTextWithChain(code, cleanCodes.slice(0, idx)),
  ) as StageTuple;

  const encryptedVictory = encryptVictoryPayload(payload, cleanCodes);

  return {
    stageHashes,
    stageRewardCiphers,
    encryptedVictory,
  };
}

function computeSaveChecksum(
  unlockedStage: ViewState,
  answers: Partial<Record<StageNumber, string>>,
  savedAt: string,
): string {
  const ordered = Array.from({ length: TOTAL_STAGES }, (_, i) => i + 1)
    .map((n) => `${n}:${normalizeAnswer(answers[n as StageNumber] ?? '')}`)
    .join('|');
  return CryptoJS.SHA256(`${SAVE_INTEGRITY_SALT}|${unlockedStage}|${ordered}|${savedAt}`).toString(
    CryptoJS.enc.Hex,
  );
}

import type { AssistTier } from '../types';

function sanitizeAssistsUsed(
  raw?: Partial<Record<StageNumber, AssistTier>>,
): Partial<Record<StageNumber, AssistTier>> {
  const out: Partial<Record<StageNumber, AssistTier>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (let i = 1; i <= TOTAL_STAGES; i++) {
    const val = raw[i as StageNumber];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 5) {
      out[i as StageNumber] = val as AssistTier;
    }
  }
  return out;
}

export function buildSaveFileJson(progress: GameProgress): string {
  const savedAt = new Date().toISOString();
  const cleanAnswers: Partial<Record<StageNumber, string>> = {};
  for (let i = 1; i <= TOTAL_STAGES; i++) {
    const val = progress.answers[i as StageNumber];
    if (typeof val === 'string' && val.trim()) {
      cleanAnswers[i as StageNumber] = normalizeAnswer(val);
    }
  }
  const cleanAssists = sanitizeAssistsUsed(progress.assistsUsed);
  const payload: SaveFilePayload = {
    app: 'game-outside-game',
    version: 3,
    savedAt,
    unlockedStage: progress.unlockedStage,
    answers: cleanAnswers,
    assistsUsed: cleanAssists,
    checksum: computeSaveChecksum(progress.unlockedStage, cleanAnswers, savedAt),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSaveFileJson(
  rawText: string,
  config: GameConfig,
): { ok: true; progress: GameProgress; savedAt: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<SaveFilePayload>;
    if (!parsed || parsed.app !== 'game-outside-game' || parsed.version !== 3) {
      return { ok: false, error: 'ไฟล์นี้ไม่ใช่ไฟล์เซฟของเกมเวอร์ชันนี้หรือรูปแบบไม่รองรับ' };
    }
    if (
      typeof parsed.unlockedStage !== 'number' ||
      parsed.unlockedStage < 1 ||
      parsed.unlockedStage > VICTORY_VIEW ||
      !Number.isInteger(parsed.unlockedStage)
    ) {
      return { ok: false, error: 'ข้อมูลด่านในไฟล์เซฟไม่ถูกต้อง' };
    }
    if (!parsed.savedAt || typeof parsed.savedAt !== 'string' || !parsed.checksum) {
      return { ok: false, error: 'ไฟล์เซฟขาดข้อมูลตรวจสอบความถูกต้อง' };
    }

    const cleanAnswers: Partial<Record<StageNumber, string>> = {};
    const rawAnswers = parsed.answers ?? {};
    for (let i = 1; i <= TOTAL_STAGES; i++) {
      const val = rawAnswers[i as StageNumber];
      if (typeof val === 'string' && val.trim()) {
        cleanAnswers[i as StageNumber] = normalizeAnswer(val);
      }
    }

    const expectedChecksum = computeSaveChecksum(
      parsed.unlockedStage as ViewState,
      cleanAnswers,
      parsed.savedAt,
    );
    if (expectedChecksum !== parsed.checksum) {
      return { ok: false, error: 'ไฟล์เซฟถูกแก้ไขหรือเสียหาย ไม่สามารถโหลดได้' };
    }

    let highestVerified: ViewState = 1;
    for (let i = 1; i <= TOTAL_STAGES; i++) {
      const st = i as StageNumber;
      const ans = cleanAnswers[st];
      const expectedHash = config.stageHashes[i - 1];
      if (ans && expectedHash && verifyAnswer(ans, expectedHash)) {
        highestVerified = Math.min(VICTORY_VIEW, i + 1) as ViewState;
      } else {
        break;
      }
    }

    return {
      ok: true,
      progress: {
        unlockedStage: highestVerified,
        answers: cleanAnswers,
        assistsUsed: sanitizeAssistsUsed(parsed.assistsUsed),
      },
      savedAt: parsed.savedAt,
    };
  } catch {
    return { ok: false, error: 'ไม่สามารถอ่านไฟล์เซฟได้ (รูปแบบ JSON ไม่ถูกต้อง)' };
  }
}

export function getActiveConfig(): GameConfig {
  if (typeof window !== 'undefined' && window.GAME_CONFIG) {
    const raw = window.GAME_CONFIG as GameConfig;
    if (Array.isArray(raw.stageHashes) && raw.stageHashes.length === TOTAL_STAGES) {
      return raw;
    }
  }
  return {
    stageHashes: ['', '', '', '', '', '', '', '', '', ''],
    stageRewardCiphers: ['', '', '', '', '', '', '', '', '', ''],
    encryptedVictory: '',
  };
}
