import { useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, Upload } from 'lucide-react';
import { TOTAL_STAGES, VICTORY_VIEW, type ViewState } from '../types';

interface SaveLoadBarProps {
  unlockedStage: ViewState;
  onExportSave: () => void;
  onImportSaveFile: (jsonText: string) => { ok: true; message: string } | { ok: false; error: string };
}

export function SaveLoadBar({
  unlockedStage,
  onExportSave,
  onImportSaveFile,
}: SaveLoadBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleExport = () => {
    onExportSave();
    setFeedback({ type: 'ok', text: 'ดาวน์โหลดไฟล์เซฟ (.json) เรียบร้อยแล้ว' });
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportSaveFile(text);
      if (res.ok) {
        setFeedback({ type: 'ok', text: res.message });
      } else {
        setFeedback({ type: 'err', text: res.error });
      }
    } catch {
      setFeedback({ type: 'err', text: 'ไม่สามารถอ่านไฟล์ได้ กรุณาลองใหม่อีกครั้ง' });
    }
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const solvedCount = unlockedStage === VICTORY_VIEW ? TOTAL_STAGES : Math.max(0, unlockedStage - 1);

  return (
    <div className="mb-2.5 flex flex-col gap-1.5 rounded-xl border border-zinc-800/80 bg-[#0D1015] px-2.5 py-1.5 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:gap-2.5 sm:px-3.5 sm:py-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
        <span>ความคืบหน้า:</span>
        <span className="font-semibold text-emerald-400 tabular-nums">
          ผ่านแล้ว {solvedCount}/{TOTAL_STAGES} ด่าน
        </span>
        {feedback && (
          <span
            role="status"
            className={`inline-flex items-center gap-1 ${
              feedback.type === 'ok' ? 'text-emerald-300' : 'text-orange-400'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-500/60 hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>บันทึกเซฟ (.json)</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-orange-500/60 hover:text-orange-300 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>โหลดไฟล์เซฟ</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
          aria-label="เลือกไฟล์เซฟความคืบหน้า"
        />
      </div>
    </div>
  );
}
