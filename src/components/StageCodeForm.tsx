import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  KeyRound,
} from 'lucide-react';
import type { StageNumber } from '../types';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';

interface StageCodeFormProps {
  stageNumber: StageNumber;
  stageHash: string;
  isWonInGame: boolean;
  revealedCode: string;
  isSolved: boolean;
  savedAnswer?: string;
  nextLabel: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

export function StageCodeForm({
  stageNumber,
  stageHash,
  isWonInGame,
  revealedCode,
  isSolved,
  savedAnswer,
  nextLabel,
  onSolved,
  onGoNext,
}: StageCodeFormProps) {
  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopy = async () => {
    if (!revealedCode) return;
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleAutoFill = () => {
    if (!revealedCode) return;
    setAnswer(revealedCode);
    setErrorMsg('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg(`ยังไม่ได้กรอกรหัสผ่านด่าน ${stageNumber} เล่นเกมให้ชนะก่อนเพื่อรับรหัส`);
      return;
    }
    if (verifyAnswer(clean, stageHash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('รหัสไม่ถูกต้อง กรุณาตรวจสอบรหัสที่ได้หลังชนะเกมอีกครั้ง');
    }
  };

  return (
    <div className="space-y-4 border-t border-zinc-800/80 pt-5">
      {isWonInGame && revealedCode && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/45 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-mono text-xs text-emerald-400">
              <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>รหัสผ่านด่านที่ {stageNumber} (Stage Clear Code)</span>
            </div>
            <div className="font-mono text-xl font-bold tracking-widest text-white">
              {revealedCode}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#080A0D] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>คัดลอกแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>คัดลอกรหัส</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleAutoFill}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>ใส่รหัสลงช่องเลย</span>
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <label htmlFor={`stage-${stageNumber}-code-input`} className="block text-sm font-medium text-zinc-200">
          กรอกรหัสผ่านด่านที่ {stageNumber} เพื่อไปต่อ
        </label>
        <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
          <input
            id={`stage-${stageNumber}-code-input`}
            type="text"
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value.toUpperCase());
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="เล่นเกมให้ผ่านเพื่อรับรหัส..."
            autoComplete="off"
            spellCheck={false}
            className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 py-2.5 font-mono text-base uppercase tracking-wider text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>ยืนยันรหัสไปต่อ</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {errorMsg && (
          <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-orange-400">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </p>
        )}

        {isSolved && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>ผ่านด่านที่ {stageNumber} แล้ว! พร้อมลุยต่อได้เลย</span>
            </div>
            <button
              type="button"
              onClick={onGoNext}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{nextLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
