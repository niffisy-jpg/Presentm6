import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  KeyRound,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { GameConfig, StageTuple } from '../types';
import {
  generateGameConfigFromCodes,
  normalizeAnswer,
  validateStageCode,
} from '../utils/crypto';
import { buildStandaloneHtml } from '../utils/standaloneHtmlBuilder';

interface CreatorSetupModalProps {
  onApplyConfigLive: (newConfig: GameConfig) => void;
}

const STAGE_LABELS = [
  'ด่าน 1 · Iron Bastion (2D)',
  'ด่าน 2 · Skyway Interceptor (3D)',
  'ด่าน 3 · Twin Surge (2D)',
  'ด่าน 4 · Obsidian Stalker (3D)',
  'ด่าน 5 · Prism Tempest (2D)',
  'ด่าน 6 · Spire Sentinel (3D)',
  'ด่าน 7 · Crossfire Duo (2D)',
  'ด่าน 8 · Tempest Wire (2D)',
  'ด่าน 9 · Crucible Gauntlet (3D)',
  'ด่าน 10 · Sovereign Apex (3D)',
];

const DEFAULT_PLACEHOLDERS: StageTuple = [
  'BASTION01',
  'SKYWAY02',
  'SURGE03',
  'STALKER04',
  'PRISM05',
  'SPIRE06',
  'DUO07',
  'WIRE08',
  'CRUCIBLE09',
  'APEX10',
];

function randomCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${suffix}`;
}

export function CreatorSetupModal({ onApplyConfigLive }: CreatorSetupModalProps) {
  const [codes, setCodes] = useState<string[]>([...DEFAULT_PLACEHOLDERS]);
  const [steamKey, setSteamKey] = useState<string>('YXTW2-45849-Q4DMP');
  const [victoryMessage, setVictoryMessage] = useState<string>(
    'ยินดีด้วย! ผ่านครบทั้ง 10 ด่านแล้ว ขอให้สนุกกับของขวัญข้างล่างนี้เลย!',
  );
  const [senderTag, setSenderTag] = useState<string>('Take Your Gift · 10-Stage Edition');

  const [errorMsg, setErrorMsg] = useState<string>('');
  const [generatedConfig, setGeneratedConfig] = useState<GameConfig | null>(null);
  const [copiedConfig, setCopiedConfig] = useState<boolean>(false);

  const handleRandomizeCodes = () => {
    const prefixes = ['BST', 'SKY', 'SRG', 'STK', 'PRS', 'SPR', 'DUO', 'WIR', 'CRC', 'APX'];
    setCodes(prefixes.map((p) => randomCode(p)));
    setErrorMsg('');
  };

  const handleGenerate = (e: FormEvent) => {
    e.preventDefault();
    const normalized = codes.map(normalizeAnswer);
    const cleanKey = steamKey.trim();
    const cleanMsg = victoryMessage.trim();

    if (normalized.some((c) => !c) || !cleanKey || !cleanMsg) {
      setErrorMsg('กรุณากรอกรหัสผ่านทั้ง 10 ด่าน Steam Key และข้อความให้ครบทุกช่อง');
      return;
    }

    for (let i = 0; i < 10; i++) {
      if (!validateStageCode(normalized[i])) {
        setErrorMsg(
          `รหัสผ่านด่าน ${i + 1} ต้องเป็นตัวอักษร A-Z, ตัวเลข 0-9 หรือขีด "-" ความยาว 3–24 ตัว`,
        );
        return;
      }
    }

    setErrorMsg('');
    const newConfig = generateGameConfigFromCodes(normalized as StageTuple, {
      steamKey: cleanKey,
      victoryMessage: cleanMsg,
      senderTag: senderTag.trim() || 'Take Your Gift',
    });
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
          <span>หน้าต่างตั้งค่าสำหรับผู้สร้าง · ?setup=true</span>
        </div>
        <h1
          id="setup-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
        >
          ตั้งค่ารหัสผ่านทั้ง 10 ด่านและของขวัญ (Creator Setup Mode)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          กำหนดรหัสผ่านด่าน (Stage Clear Code) สำหรับทั้ง 10 ด่านและ Steam Key ของขวัญ เมื่อผู้เล่นเล่นผ่านแต่ละด่าน ระบบจะเปิดเผยรหัสของด่านนั้นให้โดยอัตโนมัติ
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="space-y-5 rounded-xl border border-zinc-800 bg-[#10141A] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-white">รหัสผ่านประจำด่าน (A-Z, 0-9, -)</span>
          <button
            type="button"
            onClick={handleRandomizeCodes}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-emerald-300 cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>สุ่มรหัสใหม่ทั้ง 10 ด่าน</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {STAGE_LABELS.map((label, idx) => (
            <div key={label} className="space-y-1.5">
              <label htmlFor={`setup-ans-${idx + 1}`} className="block text-xs font-medium text-zinc-300">
                {label}
              </label>
              <input
                id={`setup-ans-${idx + 1}`}
                type="text"
                value={codes[idx]}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setCodes((prev) => prev.map((c, i) => (i === idx ? val : c)));
                }}
                placeholder={`เช่น ${DEFAULT_PLACEHOLDERS[idx]}`}
                className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 font-mono text-sm uppercase text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          ))}
        </div>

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
          <span>สร้างโค้ดเข้ารหัส 10 ด่าน (Generate)</span>
        </button>
      </form>

      {generatedConfig && (
        <div className="space-y-5 rounded-xl border border-emerald-500/40 bg-[#10141A] p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-emerald-400">
                สร้างโค้ดเข้ารหัสครบ 10 ด่านสำเร็จ!
              </h2>
              <p className="text-xs text-zinc-400">
                ดาวน์โหลดเป็นไฟล์ index.html เดี่ยวเพื่อส่งให้เพื่อนเล่น หรือกดทดลองเล่นเลย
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

          <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-[#080A0D] p-4 font-mono text-xs leading-relaxed text-emerald-300">
            {configSnippet}
          </pre>
        </div>
      )}
    </section>
  );
}
