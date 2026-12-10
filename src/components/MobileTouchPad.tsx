import { useRef, useState, type ReactNode } from 'react';

interface AnalogJoystickProps {
  mode?: '2d' | 'horizontal';
  label?: string;
  accent?: 'emerald' | 'sky' | 'amber';
  onChange: (vec: { x: number; y: number }) => void;
  onFlickUp?: () => void;
}

export function AnalogJoystick({
  mode = '2d',
  label = 'บังคับทิศทาง',
  accent = 'emerald',
  onChange,
  onFlickUp,
}: AnalogJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const flickedRef = useRef<boolean>(false);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const maxR = 40;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;

    if (mode === 'horizontal' && onFlickUp && dy < -28 && !flickedRef.current) {
      flickedRef.current = true;
      onFlickUp();
    }
    if (mode === 'horizontal') {
      dy = Math.max(-16, Math.min(16, dy * 0.35));
    }

    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy, active: true });
    onChange({
      x: Math.abs(dx) < 5 ? 0 : dx / maxR,
      y: mode === 'horizontal' ? 0 : Math.abs(dy) < 5 ? 0 : dy / maxR,
    });
  };

  const reset = () => {
    pointerIdRef.current = null;
    flickedRef.current = false;
    setKnob({ x: 0, y: 0, active: false });
    onChange({ x: 0, y: 0 });
  };

  const knobBg =
    accent === 'sky'
      ? 'bg-sky-400 shadow-[0_0_14px_rgba(56,189,248,0.55)]'
      : accent === 'amber'
        ? 'bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)]'
        : 'bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.55)]';

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        ref={padRef}
        role="application"
        aria-label={label}
        onPointerDown={(e) => {
          e.preventDefault();
          pointerIdRef.current = e.pointerId;
          flickedRef.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          reset();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          reset();
        }}
        className={`relative flex h-[116px] w-[116px] touch-none select-none items-center justify-center rounded-full border-2 transition-colors ${
          knob.active
            ? 'border-emerald-400/70 bg-zinc-900/95'
            : 'border-zinc-700/80 bg-[#0A0E14]'
        }`}
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-zinc-800" />
        <span className="pointer-events-none absolute left-2 text-[10px] font-mono text-zinc-500">◀</span>
        <span className="pointer-events-none absolute right-2 text-[10px] font-mono text-zinc-500">▶</span>
        {mode === '2d' ? (
          <>
            <span className="pointer-events-none absolute top-1.5 text-[10px] font-mono text-zinc-500">▲</span>
            <span className="pointer-events-none absolute bottom-1.5 text-[10px] font-mono text-zinc-500">▼</span>
          </>
        ) : onFlickUp ? (
          <span className="pointer-events-none absolute top-1.5 text-[9px] font-mono text-zinc-400">▲JUMP</span>
        ) : null}

        <div
          className={`pointer-events-none h-11 w-11 rounded-full transition-transform duration-75 ${knobBg}`}
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
        />
      </div>
      <span className="text-[11px] font-mono text-zinc-400">{label}</span>
    </div>
  );
}

interface TouchButtonProps {
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  onPress?: () => void;
  onHoldChange?: (held: boolean) => void;
}

export function TouchActionButton({
  children,
  className = '',
  disabled = false,
  onPress,
  onHoldChange,
}: TouchButtonProps) {
  const activePtrRef = useRef<number | null>(null);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        activePtrRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Fallback if synthetic event
        }
        onPress?.();
        onHoldChange?.(true);
      }}
      onPointerUp={(e) => {
        if (activePtrRef.current === e.pointerId) {
          activePtrRef.current = null;
          onHoldChange?.(false);
        }
      }}
      onPointerCancel={(e) => {
        if (activePtrRef.current === e.pointerId) {
          activePtrRef.current = null;
          onHoldChange?.(false);
        }
      }}
      onLostPointerCapture={() => {
        if (activePtrRef.current !== null) {
          activePtrRef.current = null;
          onHoldChange?.(false);
        }
      }}
      className={`touch-none select-none ${className}`}
    >
      {children}
    </button>
  );
}

export function TelegraphLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-zinc-800/80 bg-[#080A0D] px-3 py-2 text-[11px] font-mono text-zinc-300">
      <span className="text-zinc-400">สัญญาณก่อนศัตรูโจมตี:</span>
      <span className="inline-flex items-center gap-1.5 text-amber-300">
        <span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-400" aria-hidden="true" />
        Spark ส้ม = กัน / Parry ได้
      </span>
      <span className="inline-flex items-center gap-1.5 text-red-400">
        <span className="inline-block h-2.5 w-2.5 rotate-45 bg-red-500" aria-hidden="true" />
        Spark แดง = ห้ามกัน Dash/กระโดดหลบ
      </span>
      <span className="inline-flex items-center gap-1.5 text-sky-300">
        <span className="inline-block h-2.5 w-2.5 rotate-45 bg-sky-400" aria-hidden="true" />
        Spark ฟ้า = กระสุน/เลเซอร์พุ่งมา
      </span>
    </div>
  );
}

