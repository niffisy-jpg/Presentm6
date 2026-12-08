import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Play,
  Sparkles,
} from 'lucide-react';
import type { GameConfig } from '../types';
import {
  encryptTextWithChain,
  encryptVictoryPayload,
  hashAnswer,
  normalizeAnswer,
} from '../utils/crypto';
import {
  MorseAudioPlayer,
  encodeToMorseUnits,
  validateMorseText,
} from '../utils/morse';
import {
  encodeBinaryRows,
  encodeDtmfTones,
  rot13Encrypt,
  validateAlphaOnly,
  validateAsciiCode,
  validateDigitsOnly,
} from '../utils/ciphers';
import { generateStegoPngDataUrl } from '../utils/stegoCanvas';
import { buildStandaloneHtml } from '../utils/standaloneHtmlBuilder';

interface CreatorSetupModalProps {
  onApplyConfigLive: (newConfig: GameConfig) => void;
}

export function CreatorSetupModal({ onApplyConfigLive }: CreatorSetupModalProps) {
  const [ans1, setAns1] = useState<string>('');
  const [ans2, setAns2] = useState<string>('');
  const [ans3, setAns3] = useState<string>('');
  const [ans4, setAns4] = useState<string>('');
  const [ans5, setAns5] = useState<string>('');
  const [ans6, setAns6] = useState<string>('');
  const [ans7, setAns7] = useState<string>('');
  const [ans8, setAns8] = useState<string>('');
  const [steamKey, setSteamKey] = useState<string>('');
  const [victoryMessage, setVictoryMessage] = useState<string>(
    'สวัสดีปีใหม่! ขอบคุณที่ร่วมสนุกจนผ่านครบทุกด่าน ขอให้เป็นปีที่ดีและสนุกกับของขวัญข้างล่างนี้นะ!',
  );
  const [senderTag, setSenderTag] = useState<string>(
    'ส่งจากเพื่อนของคุณ · Game Outside Game',
  );

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedConfig, setGeneratedConfig] = useState<GameConfig | null>(null);
  const [copiedConfig, setCopiedConfig] = useState<boolean>(false);
  const [previewBoost, setPreviewBoost] = useState<boolean>(false);
  const playerRef = useRef<MorseAudioPlayer | null>(null);

  const handleTestMorse = () => {
    const { valid, invalidChars } = validateMorseText(ans1);
    if (!valid) {
      setErrorMsg(
        invalidChars.length
          ? `ด่าน 1 รองรับเฉพาะ A-Z และ 0-9 (พบตัวอักษรที่ใช้ไม่ได้: ${invalidChars.join(', ')})`
          : 'กรุณากรอกคำตอบด่าน 1 ก่อนทดสอบเสียง',
      );
      return;
    }
    setErrorMsg('');
    if (!playerRef.current) playerRef.current = new MorseAudioPlayer();
    const units = encodeToMorseUnits(ans1);
    playerRef.current.play(
      units,
      1.0,
      () => {},
      () => {},
    );
  };

  const handleGenerate = (e: FormEvent) => {
    e.preventDefault();
    const c1 = normalizeAnswer(ans1);
    const c2 = normalizeAnswer(ans2);
    const c3 = normalizeAnswer(ans3);
    const c4 = normalizeAnswer(ans4);
    const c5 = normalizeAnswer(ans5);
    const c6 = normalizeAnswer(ans6);
    const c7 = normalizeAnswer(ans7);
    const c8 = normalizeAnswer(ans8);
    const cleanKey = steamKey.trim();
    const cleanMsg = victoryMessage.trim();

    if (!c1 || !c2 || !c3 || !c4 || !c5 || !c6 || !c7 || !c8 || !cleanKey || !cleanMsg) {
      setErrorMsg('กรุณากรอกคำตอบครบทั้ง 8 ด่าน Steam Key และคำอวยพรให้ครบทุกช่อง');
      return;
    }

    const morseValidation = validateMorseText(c1);
    if (!morseValidation.valid) {
      setErrorMsg(
        `คำตอบด่าน 1 ต้องเป็น A-Z หรือ 0-9 เท่านั้น (พบ: ${morseValidation.invalidChars.join(', ')})`,
      );
      return;
    }
    if (!validateAsciiCode(c3) || !validateAsciiCode(c4)) {
      setErrorMsg('รหัสรางวัลจากเกม 2D (ด่าน 3) และ 3D (ด่าน 4) ควรเป็น A-Z, 0-9 หรือขีด -');
      return;
    }
    if (!validateDigitsOnly(c5)) {
      setErrorMsg('คำตอบด่าน 5 (DTMF เสียงโทรศัพท์) ต้องเป็นตัวเลข 0-9 ล้วนเท่านั้น');
      return;
    }
    if (!validateAsciiCode(c6)) {
      setErrorMsg('คำตอบด่าน 6 (Binary LED) ต้องเป็นตัวอักษร ASCII (A-Z, 0-9, -)');
      return;
    }
    if (!validateAlphaOnly(c7)) {
      setErrorMsg('คำตอบด่าน 7 (พิกัด ROT13) ต้องเป็นตัวอักษรภาษาอังกฤษ A-Z ล้วนเท่านั้น');
      return;
    }

    setErrorMsg('');

    const stage1MorseUnits = encodeToMorseUnits(c1);
    const stage2ImageBase64 = generateStegoPngDataUrl(c2);
    const stage3RewardCipher = encryptTextWithChain(c3, [c1, c2]);
    const stage4RewardCipher = encryptTextWithChain(c4, [c1, c2, c3]);
    const stage5DtmfTones = encodeDtmfTones(c5);
    const stage6BinaryRows = encodeBinaryRows(c6);
    const stage7Cipher = rot13Encrypt(c7);

    const encryptedVictory = encryptVictoryPayload(
      {
        steamKey: cleanKey,
        victoryMessage: cleanMsg,
        senderTag: senderTag.trim() || 'Game Outside Game',
      },
      [c1, c2, c3, c4, c5, c6, c7, c8],
    );

    const newConfig: GameConfig = {
      stage1Hash: hashAnswer(c1),
      stage1MorseUnits,
      stage2Hash: hashAnswer(c2),
      stage2ImageBase64,
      stage3Hash: hashAnswer(c3),
      stage3RewardCipher,
      stage4Hash: hashAnswer(c4),
      stage4RewardCipher,
      stage5Hash: hashAnswer(c5),
      stage5DtmfTones,
      stage6Hash: hashAnswer(c6),
      stage6BinaryRows,
      stage7Hash: hashAnswer(c7),
      stage7Cipher,
      stage8Hash: hashAnswer(c8),
      encryptedVictory,
    };

    setGeneratedConfig(newConfig);
  };

  const configSnippet = generatedConfig
    ? `const CONFIG = ${JSON.stringify(generatedConfig, null, 2)};\nwindow.GAME_CONFIG = CONFIG;`
    : '';

  const handleCopyConfig = async () => {
    if (!configSnippet) return;
    try {
      await navigator.clipboard.writeText(configSnippet);
      setCopiedConfig(true);
      window.setTimeout(() => setCopiedConfig(false), 2500);
    } catch {
      setCopiedConfig(false);
    }
  };

  const handleDownloadStandaloneHtml = () => {
    if (!generatedConfig) return;
    const html = buildStandaloneHtml(generatedConfig);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="setup-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-mono text-orange-400">
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>หน้าต่างลับสำหรับผู้สร้าง · ?setup=true</span>
        </div>
        <h1
          id="setup-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
        >
          ตั้งค่าปริศนาทั้ง 8 ด่าน (Creator Setup Mode)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          กำหนดคำตอบทั้ง 8 ด่านและ Steam Key จริง ระบบจะสร้างค่า SHA-256 Hash, ภาพซ่อนรหัส, เสียง Morse/DTMF, ไบนารี, และเข้ารหัสหน้า Victory ด้วย AES-256 โดยใช้คำตอบทั้ง 8 ด่านต่อกันเป็น Key
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="space-y-5 rounded-xl border border-zinc-800 bg-[#10141A] p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Stage 1 */}
          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="setup-ans1" className="block text-sm font-medium text-zinc-200">
              ด่าน 1 · Audio Morse Code (เฉพาะ A-Z, 0-9)
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="setup-ans1"
                type="text"
                value={ans1}
                onChange={(e) => setAns1(e.target.value.toUpperCase())}
                placeholder="เช่น OUTSIDE"
                className="min-h-[44px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTestMorse}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ทดสอบเสียง Morse</span>
              </button>
            </div>
          </div>

          {/* Stage 2 */}
          <div className="space-y-2">
            <label htmlFor="setup-ans2" className="block text-sm font-medium text-zinc-200">
              ด่าน 2 · Dark Stego PNG (#030303)
            </label>
            <input
              id="setup-ans2"
              type="text"
              value={ans2}
              onChange={(e) => setAns2(e.target.value.toUpperCase())}
                placeholder="เช่น DARKCODE"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 3 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans3" className="block text-sm font-medium text-zinc-200">
                ด่าน 3 · รหัสลับรางวัลเกม 2D
              </label>
              <input
                id="setup-ans3"
                type="text"
                value={ans3}
                onChange={(e) => setAns3(e.target.value.toUpperCase())}
                placeholder="เช่น ARCADE99"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 4 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans4" className="block text-sm font-medium text-zinc-200">
                ด่าน 4 · รหัสลับใน Vault 3D
              </label>
              <input
                id="setup-ans4"
                type="text"
                value={ans4}
                onChange={(e) => setAns4(e.target.value.toUpperCase())}
                placeholder="เช่น CUBE3D"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 5 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans5" className="block text-sm font-medium text-zinc-200">
                ด่าน 5 · เบอร์ DTMF โทรศัพท์ (ตัวเลข 0-9 ล้วน)
              </label>
              <input
                id="setup-ans5"
                type="text"
                inputMode="numeric"
                value={ans5}
                onChange={(e) => setAns5(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="เช่น 987654"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 6 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans6" className="block text-sm font-medium text-zinc-200">
                ด่าน 6 · แผงไฟ Binary LED (A-Z, 0-9)
              </label>
              <input
                id="setup-ans6"
                type="text"
                value={ans6}
                onChange={(e) => setAns6(e.target.value.toUpperCase())}
                placeholder="เช่น HEXCODE"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 7 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans7" className="block text-sm font-medium text-zinc-200">
                ด่าน 7 · เข้ารหัสเลื่อนตัวอักษร Shift K=13 (เฉพาะ A-Z)
              </label>
              <input
                id="setup-ans7"
                type="text"
                value={ans7}
                onChange={(e) => setAns7(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                placeholder="เช่น CIPHERKEY"
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Stage 8 */}
            <div className="space-y-2">
              <label htmlFor="setup-ans8" className="block text-sm font-medium text-zinc-200">
                ด่าน 8 · DNA + รหัสจากของจริงนอกจอ (เช่น PART1-XXXX)
              </label>
              <input
                id="setup-ans8"
                type="text"
                value={ans8}
                onChange={(e) => setAns8(e.target.value.toUpperCase())}
                placeholder="เช่น PART1-XXXX"
              className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Steam Key & Sender */}
        <div className="grid gap-4 border-t border-zinc-800/80 pt-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="setup-key" className="block text-sm font-medium text-zinc-200">
              Steam Key จริง (จะถูกเข้ารหัสด้วย AES-256)
            </label>
            <input
              id="setup-key"
              type="text"
              value={steamKey}
              onChange={(e) => setSteamKey(e.target.value)}
              placeholder="XXXXX-XXXXX-XXXXX"
              className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm text-emerald-300 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="setup-sender" className="block text-sm font-medium text-zinc-200">
              ชื่อผู้ส่ง / แท็กท้ายหน้า Victory
            </label>
            <input
              id="setup-sender"
              type="text"
              value={senderTag}
              onChange={(e) => setSenderTag(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Victory Greeting */}
        <div className="space-y-2">
          <label htmlFor="setup-msg" className="block text-sm font-medium text-zinc-200">
            ข้อความอวยพร / ของขวัญ (จะถูกเข้ารหัสด้วย AES-256)
          </label>
          <textarea
            id="setup-msg"
            rows={4}
            value={victoryMessage}
            onChange={(e) => setVictoryMessage(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-[#080A0D] p-3.5 text-sm leading-relaxed text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <p role="alert" className="flex items-center gap-2 text-sm text-orange-400">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        <button
          type="submit"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 cursor-pointer"
        >
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>สร้างโค้ดเข้ารหัส 8 ด่าน (Generate)</span>
        </button>
      </form>

      {/* Generated Output Panel */}
      {generatedConfig && (
        <div className="space-y-5 rounded-xl border border-emerald-500/40 bg-[#10141A] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-emerald-400">
                สร้างโค้ดเข้ารหัสครบ 8 ด่านสำเร็จ!
              </h2>
              <p className="text-xs text-zinc-400">
                ก๊อปปี้ CONFIG ไปวางทับใน index.html หรือกดดาวน์โหลดเป็นไฟล์ index.html เดี่ยวได้เลย
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyConfig()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedConfig ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>คัดลอก CONFIG แล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>คัดลอก CONFIG</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadStandaloneHtml}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-orange-500/50 bg-orange-500/15 px-4 py-2 text-xs font-semibold text-orange-300 hover:bg-orange-500/25 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ดาวน์โหลด Single index.html</span>
              </button>

              <button
                type="button"
                onClick={() => onApplyConfigLive(generatedConfig)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ทดลองเล่นด้วยค่านี้เลย</span>
              </button>
            </div>
          </div>

          {/* Creator-Only Stego Image Preview Check */}
          <div className="space-y-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-zinc-400">
                เช็กภาพ Steganography ด่าน 2 (ผู้สร้างดูเท่านั้น)
              </span>
              <button
                type="button"
                onClick={() => setPreviewBoost((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:border-zinc-500 cursor-pointer"
              >
                {previewBoost ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ปิดโหมดเร่งแสง</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>เร่งแสงเช็กข้อความ (#030303)</span>
                  </>
                )}
              </button>
            </div>
            <div className="overflow-hidden rounded border border-zinc-800 bg-black">
              <img
                src={generatedConfig.stage2ImageBase64}
                alt="ตัวอย่างภาพซ่อนรหัสด่าน 2"
                className="mx-auto block h-auto w-full max-w-md"
                style={{
                  filter: previewBoost ? 'brightness(40) contrast(8)' : 'none',
                }}
              />
            </div>
          </div>

          {/* Code Block */}
          <pre className="max-h-80 overflow-auto rounded-lg border border-zinc-800 bg-[#080A0D] p-4 font-mono text-xs leading-relaxed text-emerald-300">
            {configSnippet}
          </pre>
        </div>
      )}
    </section>
  );
}
