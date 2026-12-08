import CryptoJS from 'crypto-js';
import type { GameConfig, VictoryPayload } from '../types';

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

export function encryptTextWithChain(
  secretText: string,
  priorAnswers: string[],
): string {
  const key = priorAnswers.map(normalizeAnswer).join('');
  return CryptoJS.AES.encrypt(normalizeAnswer(secretText), key).toString();
}

export function decryptTextWithChain(
  ciphertext: string,
  priorAnswers: string[],
): string {
  try {
    const key = priorAnswers.map(normalizeAnswer).join('');
    if (!key || !ciphertext) return '';
    const bytes = CryptoJS.AES.decrypt(ciphertext, key);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch {
    return '';
  }
}

export function encryptVictoryPayload(
  payload: VictoryPayload,
  answers: [string, string, string, string, string, string, string, string],
): string {
  const combinedKey = answers.map(normalizeAnswer).join('');
  return CryptoJS.AES.encrypt(JSON.stringify(payload), combinedKey).toString();
}

export function decryptVictoryPayload(
  ciphertext: string,
  answers: [string, string, string, string, string, string, string, string],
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

export function getActiveConfig(): GameConfig {
  if (typeof window !== 'undefined' && window.GAME_CONFIG) {
    const raw = window.GAME_CONFIG as GameConfig & { stage7OskCipher?: string };
    return {
      ...raw,
      stage7Cipher: raw.stage7Cipher ?? raw.stage7OskCipher ?? '',
    };
  }
  return {
    stage1Hash: '',
    stage1MorseUnits: [],
    stage2Hash: '',
    stage2ImageBase64: '',
    stage3Hash: '',
    stage3RewardCipher: '',
    stage4Hash: '',
    stage4RewardCipher: '',
    stage5Hash: '',
    stage5DtmfTones: [],
    stage6Hash: '',
    stage6BinaryRows: [],
    stage7Hash: '',
    stage7Cipher: '',
    stage8Hash: '',
    encryptedVictory: '',
  };
}
