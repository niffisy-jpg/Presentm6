import { useEffect, useRef, useState, type ReactNode } from 'react';

export function triggerHaptic(ms = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported environments
  }
}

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

  const maxR = 42;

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
      triggerHaptic(12);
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
      ? 'bg-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.65)]'
      : accent === 'amber'
        ? 'bg-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
        : 'bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.65)]';

  const padActiveStyle =
    accent === 'sky'
      ? 'scale-[1.03] border-sky-400/80 bg-zinc-900/95 ring-2 ring-sky-400/35 shadow-[0_0_18px_rgba(56,189,248,0.24)]'
      : accent === 'amber'
        ? 'scale-[1.03] border-amber-400/80 bg-zinc-900/95 ring-2 ring-amber-400/35 shadow-[0_0_18px_rgba(251,191,36,0.24)]'
        : 'scale-[1.03] border-emerald-400/80 bg-zinc-900/95 ring-2 ring-emerald-400/35 shadow-[0_0_18px_rgba(52,211,153,0.24)]';

  return (
    <div className="flex flex-col items-center gap-1 select-none shrink-0">
      <div
        ref={padRef}
        role="application"
        aria-label={label}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          pointerIdRef.current = e.pointerId;
          flickedRef.current = false;
          triggerHaptic(12);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic events
          }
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
        onLostPointerCapture={() => {
          if (pointerIdRef.current !== null) {
            reset();
          }
        }}
        className={`relative flex h-[120px] w-[120px] sm:h-[124px] sm:w-[124px] touch-none select-none items-center justify-center rounded-full border-2 transition-all duration-100 ${
          knob.active ? padActiveStyle : 'border-zinc-700/80 bg-[#0A0E14]'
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
          className={`pointer-events-none h-11 w-11 rounded-full transition-transform duration-75 ${
            knob.active ? 'scale-105' : ''
          } ${knobBg}`}
          style={{ transform: `translate3d(${knob.x}px, ${knob.y}px, 0)` }}
        />
      </div>
      <span className="text-[10px] sm:text-[11px] font-mono leading-none text-zinc-400">{label}</span>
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
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (disabled && activePtrRef.current !== null) {
      activePtrRef.current = null;
      setPressed(false);
      onHoldChange?.(false);
    } else if (disabled && pressed) {
      setPressed(false);
    }
  }, [disabled, pressed, onHoldChange]);

  return (
    <button
      type="button"
      disabled={disabled}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        activePtrRef.current = e.pointerId;
        setPressed(true);
        triggerHaptic(12);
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
          setPressed(false);
          onHoldChange?.(false);
        }
      }}
      onPointerCancel={(e) => {
        if (activePtrRef.current === e.pointerId) {
          activePtrRef.current = null;
          setPressed(false);
          onHoldChange?.(false);
        }
      }}
      onLostPointerCapture={() => {
        if (activePtrRef.current !== null) {
          activePtrRef.current = null;
          setPressed(false);
          onHoldChange?.(false);
        }
      }}
      className={`touch-none select-none transition-transform duration-75 ${
        pressed && !disabled ? 'scale-[0.94] brightness-110 ring-2 ring-white/30' : ''
      } ${className}`}
    >
      {children}
    </button>
  );
}

export type ActionTone = 'emerald' | 'amber' | 'sky' | 'red' | 'violet' | 'zinc';

export interface ActionButtonSpec {
  label: string;
  keyHint?: string;
  icon?: ReactNode;
  onPress?: () => void;
  onHoldChange?: (held: boolean) => void;
  disabled?: boolean;
  tone?: ActionTone;
  activeGlow?: boolean;
}

const PRIMARY_TONE_CLASSES: Record<ActionTone, string> = {
  emerald:
    'border-emerald-300/70 bg-emerald-500 text-zinc-950 shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:bg-emerald-400',
  amber:
    'border-amber-300/70 bg-amber-500 text-zinc-950 shadow-[0_0_20px_rgba(245,158,11,0.4)] hover:bg-amber-400',
  sky: 'border-sky-300/70 bg-sky-500 text-zinc-950 shadow-[0_0_20px_rgba(14,165,233,0.4)] hover:bg-sky-400',
  red: 'border-red-300/70 bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.4)] hover:bg-red-400',
  violet:
    'border-violet-300/70 bg-violet-500 text-white shadow-[0_0_20px_rgba(139,92,246,0.4)] hover:bg-violet-400',
  zinc: 'border-zinc-500 bg-zinc-200 text-zinc-950 shadow-[0_0_16px_rgba(255,255,255,0.2)] hover:bg-white',
};

const SECONDARY_TONE_CLASSES: Record<ActionTone, string> = {
  emerald:
    'border-emerald-500/60 bg-emerald-500/18 text-emerald-200 hover:bg-emerald-500/30',
  amber: 'border-amber-500/60 bg-amber-500/18 text-amber-200 hover:bg-amber-500/30',
  sky: 'border-sky-500/60 bg-sky-500/18 text-sky-200 hover:bg-sky-500/30',
  red: 'border-red-500/60 bg-red-500/18 text-red-200 hover:bg-red-500/30',
  violet: 'border-violet-500/60 bg-violet-500/18 text-violet-200 hover:bg-violet-500/30',
  zinc: 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500',
};

function renderSecondaryButton(spec: ActionButtonSpec) {
  const tone = spec.tone ?? 'zinc';
  return (
    <TouchActionButton
      disabled={spec.disabled}
      onPress={spec.onPress}
      onHoldChange={spec.onHoldChange}
      className={`inline-flex min-h-[44px] min-w-[60px] sm:min-w-[74px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold leading-tight cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        SECONDARY_TONE_CLASSES[tone]
      } ${spec.activeGlow ? 'ring-2 ring-amber-400/50 shadow-[0_0_14px_rgba(251,191,36,0.35)]' : ''}`}
    >
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        {spec.icon}
        <span>{spec.label}</span>
      </span>
      {spec.keyHint && (
        <span className="hidden sm:inline font-mono text-[9px] opacity-75">{spec.keyHint}</span>
      )}
    </TouchActionButton>
  );
}

export interface ActionClusterProps {
  primary: ActionButtonSpec;
  topRight?: ActionButtonSpec;
  midLeft?: ActionButtonSpec;
  bottomLeft?: ActionButtonSpec;
  extra?: ActionButtonSpec;
  topSlot?: ReactNode;
}

export function ActionCluster({
  primary,
  topRight,
  midLeft,
  bottomLeft,
  extra,
  topSlot,
}: ActionClusterProps) {
  const primaryTone = primary.tone ?? 'emerald';
  const hasLeftArc = Boolean(extra || midLeft || bottomLeft);

  return (
    <div className="flex flex-col items-end gap-1.5 select-none">
      {topSlot && <div className="flex flex-wrap items-center justify-end gap-1.5">{topSlot}</div>}

      <div className="flex items-end justify-end gap-2">
        {hasLeftArc && (
          <div className="flex flex-col items-end gap-1.5">
            {(extra || midLeft) && (
              <div className="flex items-center justify-end gap-1.5">
                {extra && renderSecondaryButton(extra)}
                {midLeft && renderSecondaryButton(midLeft)}
              </div>
            )}
            {bottomLeft && <div className="flex justify-end">{renderSecondaryButton(bottomLeft)}</div>}
          </div>
        )}

        <div className="flex flex-col items-center gap-1.5">
          {topRight && renderSecondaryButton(topRight)}
          <TouchActionButton
            disabled={primary.disabled}
            onPress={primary.onPress}
            onHoldChange={primary.onHoldChange}
            className={`inline-flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border-2 px-1 text-center text-[11px] font-extrabold leading-tight cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              PRIMARY_TONE_CLASSES[primaryTone]
            } ${primary.activeGlow ? 'ring-4 ring-white/40' : ''}`}
          >
            {primary.icon}
            <span className="max-w-[58px] break-words">{primary.label}</span>
            {primary.keyHint && (
              <span className="hidden sm:inline font-mono text-[9px] opacity-80">
                {primary.keyHint}
              </span>
            )}
          </TouchActionButton>
        </div>
      </div>
    </div>
  );
}

export function TelegraphLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-zinc-800/80 bg-[#080A0D] px-2.5 py-1.5 sm:px-3 sm:py-2 text-[10px] sm:text-[11px] font-mono text-zinc-300">
      <span className="text-zinc-400">สัญญาณศัตรู:</span>
      <span className="inline-flex items-center gap-1 text-amber-300">
        <span className="inline-block h-2 w-2 sm:h-2.5 sm:w-2.5 rotate-45 bg-amber-400" aria-hidden="true" />
        ส้ม = Parry ได้
      </span>
      <span className="inline-flex items-center gap-1 text-red-400">
        <span className="inline-block h-2 w-2 sm:h-2.5 sm:w-2.5 rotate-45 bg-red-500" aria-hidden="true" />
        แดง = Dash หลบ
      </span>
      <span className="inline-flex items-center gap-1 text-sky-300">
        <span className="inline-block h-2 w-2 sm:h-2.5 sm:w-2.5 rotate-45 bg-sky-400" aria-hidden="true" />
        ฟ้า = กระสุน/เลเซอร์
      </span>
    </div>
  );
}
