import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

interface VisualDrivingControlsProps {
  throttle: number;
  brake: number;
  steeringAngle: number;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  blinkerPulseOn: boolean;
  onToggleLeftBlinker: () => void;
  onToggleRightBlinker: () => void;
  onControlChange: (control: 'up' | 'down' | 'left' | 'right', active: boolean) => void;
}

/**
 * Tactile on-screen driving controls (Piscas Esq/Dir, Direção, Travar, Acelerar)
 * anchored cleanly in the bottom-left and bottom-right corners so the central 3D
 * roadway remains completely unobstructed. Works with mouse click-and-hold,
 * multi-touch, and mirrors live keyboard input.
 */
export const VisualDrivingControls: React.FC<VisualDrivingControlsProps> = ({
  throttle,
  brake,
  steeringAngle,
  blinkerLeft,
  blinkerRight,
  blinkerPulseOn,
  onToggleLeftBlinker,
  onToggleRightBlinker,
  onControlChange,
}) => {
  const controlChangeRef = useRef(onControlChange);
  controlChangeRef.current = onControlChange;

  useEffect(() => {
    const releaseAll = () => {
      controlChangeRef.current('up', false);
      controlChangeRef.current('down', false);
      controlChangeRef.current('left', false);
      controlChangeRef.current('right', false);
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointercancel', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointercancel', releaseAll);
      releaseAll();
    };
  }, []);

  const bindHold = (control: 'up' | 'down' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      onControlChange(control, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore capture release errors
      }
      onControlChange(control, false);
    },
    onPointerCancel: () => onControlChange(control, false),
    onLostPointerCapture: () => onControlChange(control, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const steeringLeftActive = steeringAngle < -0.06;
  const steeringRightActive = steeringAngle > 0.06;
  const brakeActive = brake > 0.06;
  const throttleActive = throttle > 0.06;

  return (
    <>
      {/* BOTTOM-LEFT: Turn Signals (Piscas Esq / Dir) + Visual Steering */}
      <div
        className="fixed bottom-[92px] lg:bottom-4 left-3 sm:left-4 z-20 flex flex-col gap-2 pointer-events-auto select-none touch-none"
        aria-label="Controles de piscas e direção"
      >
        {/* Piscas Esq / Dir */}
        <div
          className="flex items-center gap-1.5 p-1.5 rounded-xl border border-white/12 shadow-xl"
          style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
        >
          <button
            type="button"
            onClick={onToggleLeftBlinker}
            title="Pisca Esquerdo (Tecla Q)"
            aria-label="Pisca Esquerdo"
            aria-pressed={blinkerLeft}
            className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              blinkerLeft && blinkerPulseOn
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-md'
                : blinkerLeft
                  ? 'bg-amber-500/25 text-amber-300 border-amber-400/60'
                  : 'bg-white/6 text-slate-200 border-white/10 hover:bg-white/12'
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Pisca Esq</span>
            <span className="font-mono-num text-[10px] opacity-75">Q</span>
          </button>

          <button
            type="button"
            onClick={onToggleRightBlinker}
            title="Pisca Direito (Tecla E)"
            aria-label="Pisca Direito"
            aria-pressed={blinkerRight}
            className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              blinkerRight && blinkerPulseOn
                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-md'
                : blinkerRight
                  ? 'bg-amber-500/25 text-amber-300 border-amber-400/60'
                  : 'bg-white/6 text-slate-200 border-white/10 hover:bg-white/12'
            }`}
          >
            <span className="font-mono-num text-[10px] opacity-75">E</span>
            <span>Pisca Dir</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Visual Left / Right Steering Controls */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1.5 rounded-xl border border-white/12 shadow-xl"
          style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
        >
          <button
            type="button"
            {...bindHold('left')}
            title="Virar à Esquerda (Tecla A ou ←)"
            aria-label="Virar à Esquerda"
            className={`flex items-center justify-center gap-1 py-3 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer select-none touch-none ${
              steeringLeftActive
                ? 'bg-sky-500 text-slate-950 border-sky-300'
                : 'bg-white/6 text-slate-200 border-white/10 hover:bg-white/12'
            }`}
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Esq</span>
            <span className="font-mono-num text-[10px] opacity-70">A</span>
          </button>

          <button
            type="button"
            {...bindHold('right')}
            title="Virar à Direita (Tecla D ou →)"
            aria-label="Virar à Direita"
            className={`flex items-center justify-center gap-1 py-3 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer select-none touch-none ${
              steeringRightActive
                ? 'bg-sky-500 text-slate-950 border-sky-300'
                : 'bg-white/6 text-slate-200 border-white/10 hover:bg-white/12'
            }`}
          >
            <span className="font-mono-num text-[10px] opacity-70">D</span>
            <span>Dir</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* BOTTOM-RIGHT: Automotive Brake & Accelerator Pedals (Travar / Acelerar) */}
      <div
        className="fixed bottom-[92px] lg:bottom-4 right-3 sm:right-4 z-20 flex items-end gap-2 p-2 rounded-xl border border-white/12 shadow-2xl pointer-events-auto select-none touch-none"
        style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
        aria-label="Pedais de travão e acelerador"
      >
        {/* Travar (Brake Pedal) */}
        <button
          type="button"
          {...bindHold('down')}
          title="Travar / Marcha-atrás (Tecla S ou ↓)"
          aria-label="Travar"
          className={`relative w-[78px] h-[94px] rounded-lg border flex flex-col items-center justify-between py-2.5 px-2 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
            brakeActive
              ? 'bg-rose-600/35 border-rose-400 text-white scale-[0.97]'
              : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-rose-400/50 hover:bg-[#1c2333]'
          }`}
        >
          {/* Live pedal pressure fill */}
          <div
            className="absolute bottom-0 left-0 right-0 bg-rose-500/35 transition-all duration-75 pointer-events-none"
            style={{ height: `${Math.round(Math.min(1, brake) * 100)}%` }}
          />
          <span className="relative z-10 font-mono-num text-[10px] font-bold text-rose-300 leading-none">
            S / ↓
          </span>
          {/* Textured brake pad ribs */}
          <div className="relative z-10 w-10 flex flex-col gap-1.5 opacity-80 pointer-events-none">
            <span className={`h-1 rounded-full ${brakeActive ? 'bg-rose-300' : 'bg-slate-500'}`} />
            <span className={`h-1 rounded-full ${brakeActive ? 'bg-rose-300' : 'bg-slate-500'}`} />
            <span className={`h-1 rounded-full ${brakeActive ? 'bg-rose-300' : 'bg-slate-500'}`} />
          </div>
          <span className="relative z-10 font-display text-xs font-bold tracking-wide uppercase">
            Travar
          </span>
        </button>

        {/* Acelerar (Accelerator Pedal) */}
        <button
          type="button"
          {...bindHold('up')}
          title="Acelerar (Tecla W ou ↑)"
          aria-label="Acelerar"
          className={`relative w-[78px] h-[110px] rounded-lg border flex flex-col items-center justify-between py-2.5 px-2 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
            throttleActive
              ? 'bg-emerald-600/35 border-emerald-400 text-white scale-[0.97]'
              : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-emerald-400/50 hover:bg-[#1c2333]'
          }`}
        >
          {/* Live pedal pressure fill */}
          <div
            className="absolute bottom-0 left-0 right-0 bg-emerald-500/35 transition-all duration-75 pointer-events-none"
            style={{ height: `${Math.round(Math.min(1, throttle) * 100)}%` }}
          />
          <span className="relative z-10 font-mono-num text-[10px] font-bold text-emerald-300 leading-none">
            W / ↑
          </span>
          {/* Textured accelerator ribs */}
          <div className="relative z-10 w-8 flex flex-col gap-1.5 opacity-80 pointer-events-none">
            <span
              className={`h-1 rounded-full ${throttleActive ? 'bg-emerald-300' : 'bg-slate-500'}`}
            />
            <span
              className={`h-1 rounded-full ${throttleActive ? 'bg-emerald-300' : 'bg-slate-500'}`}
            />
            <span
              className={`h-1 rounded-full ${throttleActive ? 'bg-emerald-300' : 'bg-slate-500'}`}
            />
            <span
              className={`h-1 rounded-full ${throttleActive ? 'bg-emerald-300' : 'bg-slate-500'}`}
            />
          </div>
          <span className="relative z-10 font-display text-xs font-bold tracking-wide uppercase">
            Acelerar
          </span>
        </button>
      </div>
    </>
  );
};
