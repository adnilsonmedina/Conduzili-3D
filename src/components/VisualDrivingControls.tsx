import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Power,
} from 'lucide-react';
import type { HeadlightMode, MirrorHudMode, TransmissionMode } from '../game/types';
import { triggerHaptic, type MobileSteeringStyle } from '../game/flutterBridge';

interface VisualDrivingControlsProps {
  throttle: number;
  brake: number;
  clutchLevel: number;
  steeringAngle: number;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  blinkerPulseOn: boolean;
  headlightMode: HeadlightMode;
  hazardLights: boolean;
  mandatoryLightsActive: boolean;
  mirrorHudMode: MirrorHudMode;
  blindSpotLeft: boolean;
  blindSpotRight: boolean;
  transmissionMode: TransmissionMode;
  gear: string;
  engineStalled: boolean;
  shiftHint: 'up' | 'down' | 'clutch' | null;
  steeringStyle: MobileSteeringStyle;
  onToggleLeftBlinker: () => void;
  onToggleRightBlinker: () => void;
  onCycleHeadlights: () => void;
  onToggleHazardLights: () => void;
  onToggleMirrors: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onStartEngine: () => void;
  onAnalogSteer: (value: number | null) => void;
  onControlChange: (control: 'up' | 'down' | 'left' | 'right' | 'clutch', active: boolean) => void;
}

const HEADLIGHT_TITLES: Record<HeadlightMode, string> = {
  off: 'Luzes desligadas — Toque para ligar médios (L)',
  dipped: 'Luzes Médias ligadas — Toque para máximos (L)',
  high: 'Luzes Máximas ligadas — Toque para desligar (L)',
};

/** Realistic automotive turn-signal (pisca) lamp icon with directional blinker chevron & light emission rays */
const AutoBlinkerIcon: React.FC<{ dir: 'left' | 'right'; active?: boolean; className?: string }> = ({
  dir,
  active = false,
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 28 24"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    {dir === 'left' ? (
      <>
        {/* Realistic flashing light rays radiating from left blinker lens */}
        <path
          d="M5.2 4.2 3.1 2.2M3.2 12H0.9M5.2 19.8 3.1 21.8"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity={active ? 1 : 0.85}
        />
        {/* Sculpted automotive blinker arrowhead + housing */}
        <path
          d="M14.2 4.2 5.9 12l8.3 7.8V15.4h9.8a1.6 1.6 0 0 0 1.6-1.6v-3.6a1.6 1.6 0 0 0-1.6-1.6h-9.8V4.2Z"
          fill="currentColor"
          fillOpacity={active ? 0.98 : 0.28}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Inner optical reflector lens detail */}
        <path
          d="M13 8.8 9.6 12 13 15.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={active ? 0.38 : 0.85}
        />
      </>
    ) : (
      <>
        {/* Realistic flashing light rays radiating from right blinker lens */}
        <path
          d="M22.8 4.2 24.9 2.2M24.8 12h2.3M22.8 19.8 24.9 21.8"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity={active ? 1 : 0.85}
        />
        {/* Sculpted automotive blinker arrowhead + housing */}
        <path
          d="M13.8 4.2 22.1 12l-8.3 7.8V15.4H4a1.6 1.6 0 0 1-1.6-1.6v-3.6A1.6 1.6 0 0 1 4 8.6h9.8V4.2Z"
          fill="currentColor"
          fillOpacity={active ? 0.98 : 0.28}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Inner optical reflector lens detail */}
        <path
          d="M15 8.8 18.4 12 15 15.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={active ? 0.38 : 0.85}
        />
      </>
    )}
  </svg>
);

/** Realistic ISO 2575 automotive headlamp icon (angled beams for dipped / straight horizontal beams for high) */
const AutoHeadlightIcon: React.FC<{ mode: HeadlightMode; className?: string }> = ({
  mode,
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* D-shaped headlamp lens housing */}
    <path
      d="M12.5 6.2c4.4 0 8 2.6 8 5.8s-3.6 5.8-8 5.8c-.6 0-1-.45-1-1.05V7.25c0-.6.4-1.05 1-1.05Z"
      fill={mode !== 'off' ? 'currentColor' : 'none'}
      fillOpacity={mode !== 'off' ? 0.25 : 0}
    />
    {/* 3 beam rays: straight horizontal for High Beam, angled downward for Dipped / Off */}
    {mode === 'high' ? (
      <>
        <line x1="2.5" y1="8.2" x2="8.8" y2="8.2" />
        <line x1="2.0" y1="12" x2="8.8" y2="12" />
        <line x1="2.5" y1="15.8" x2="8.8" y2="15.8" />
      </>
    ) : (
      <>
        <line x1="3.0" y1="9.2" x2="8.8" y2="7.7" />
        <line x1="2.4" y1="13.2" x2="8.8" y2="11.7" />
        <line x1="3.0" y1="17.2" x2="8.8" y2="15.7" />
      </>
    )}
  </svg>
);

/** Realistic ISO 2575 automotive double-triangle hazard warning icon (4 Piscas) */
const AutoHazardIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 3.2 21.4 19.6H2.6L12 3.2Z" />
    <path d="M12 8.2 17.3 17.2H6.7L12 8.2Z" />
  </svg>
);

/** Realistic automotive wing mirror + rearview reflection icon */
const AutoMirrorsIcon: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 26 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* Aerodynamic automotive side-mirror housing */}
    <path
      d="M5.2 6.8C5.2 4.9 7.1 3.5 9.8 3.5h8.2c2.1 0 3.6 1.4 3.6 3.5v4.9c0 2.1-1.5 3.6-3.6 3.6H9.4c-2.4 0-4.2-1.5-4.2-3.7V6.8Z"
      fill="currentColor"
      fillOpacity={active ? 0.28 : 0.14}
    />
    {/* Door mounting stalk & base */}
    <path d="M9.6 15.5 7.4 20.2h4.2l1.6-4.7" />
    {/* Realistic diagonal mirror glass reflection streaks */}
    <line x1="9.2" y1="6.4" x2="12.2" y2="12.2" strokeWidth="1.5" opacity="0.9" />
    <line x1="13.2" y1="6.4" x2="15.4" y2="10.6" strokeWidth="1.4" opacity="0.7" />
    {/* Rear-view vision arc lines beside mirror */}
    <path d="M2.2 7.2c-.8 1.5-.8 3.5 0 5" strokeWidth="1.6" opacity={active ? 1 : 0.75} />
  </svg>
);

/**
 * Mobile-first multi-touch driving controls anchored cleanly in bottom thumb zones
 * with safe-area padding for notched iOS/Android screens & Flutter WebViews.
 * Left cluster: Single floating row of realistic automotive icons (Blinkers, Headlights, Hazards, Mirrors) + matching Left/Right Steering buttons.
 * Right cluster: Optional Manual Shifter + compact same-height Clutch/Brake/Accelerator pedals.
 */
export const VisualDrivingControls: React.FC<VisualDrivingControlsProps> = ({
  throttle,
  brake,
  clutchLevel,
  steeringAngle,
  blinkerLeft,
  blinkerRight,
  blinkerPulseOn,
  headlightMode,
  hazardLights,
  mandatoryLightsActive,
  mirrorHudMode,
  blindSpotLeft,
  blindSpotRight,
  transmissionMode,
  gear,
  engineStalled,
  shiftHint,
  steeringStyle,
  onToggleLeftBlinker,
  onToggleRightBlinker,
  onCycleHeadlights,
  onToggleHazardLights,
  onToggleMirrors,
  onShiftUp,
  onShiftDown,
  onStartEngine,
  onAnalogSteer,
  onControlChange,
}) => {
  const controlChangeRef = useRef(onControlChange);
  controlChangeRef.current = onControlChange;
  const analogSteerRef = useRef(onAnalogSteer);
  analogSteerRef.current = onAnalogSteer;

  const wheelPointerIdRef = useRef<number | null>(null);
  const wheelOriginXRef = useRef<number>(0);
  const [wheelDragging, setWheelDragging] = useState(false);

  useEffect(() => {
    const releaseAll = () => {
      controlChangeRef.current('up', false);
      controlChangeRef.current('down', false);
      controlChangeRef.current('left', false);
      controlChangeRef.current('right', false);
      controlChangeRef.current('clutch', false);
      analogSteerRef.current(null);
      wheelPointerIdRef.current = null;
      setWheelDragging(false);
    };
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pointercancel', releaseAll);
    return () => {
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pointercancel', releaseAll);
      releaseAll();
    };
  }, []);

  // Release analog steering cleanly if user switches steering style mid-drive
  useEffect(() => {
    if (steeringStyle !== 'wheel') {
      analogSteerRef.current(null);
      wheelPointerIdRef.current = null;
      setWheelDragging(false);
    }
  }, [steeringStyle]);

  const bindHold = (control: 'up' | 'down' | 'left' | 'right' | 'clutch') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
      triggerHaptic(8);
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

  // Proportional Tactile Steering Wheel Pointer Handlers (multi-touch isolated via pointerId)
  const updateWheelFromClientX = (clientX: number, rect: DOMRect) => {
    const maxSweepPx = Math.max(54, rect.width * 0.56);
    const dx = clientX - wheelOriginXRef.current;
    const normalized = Math.max(-1, Math.min(1, -dx / maxSweepPx));
    onAnalogSteer(normalized);
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (wheelPointerIdRef.current !== null) return;
    wheelPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    wheelOriginXRef.current = rect.left + rect.width * 0.5;
    setWheelDragging(true);
    triggerHaptic(8);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure
    }
    updateWheelFromClientX(e.clientX, rect);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    updateWheelFromClientX(e.clientX, rect);
  };

  const releaseWheel = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && wheelPointerIdRef.current !== e.pointerId) return;
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    wheelPointerIdRef.current = null;
    setWheelDragging(false);
    onAnalogSteer(null);
  };

  // Engine steerInput convention: +1 = Left (counter-clockwise), -1 = Right (clockwise)
  const steeringLeftActive = steeringAngle > 0.06;
  const steeringRightActive = steeringAngle < -0.06;
  const steerIntensity = Math.min(1, Math.abs(steeringAngle));
  const brakeActive = brake > 0.06;
  const throttleActive = throttle > 0.06;
  const clutchActive = clutchLevel > 0.08;
  const wheelDeg = Math.max(-135, Math.min(135, -steeringAngle * 135));

  return (
    <>
      {/* BOTTOM-LEFT THUMB ZONE: Floating Single-Row Realistic Icons (Piscas, Luzes, 4 Piscas, Espelhos) + Steering Buttons */}
      <div
        className="fixed z-30 flex flex-col items-start gap-2 pointer-events-none select-none touch-none"
        style={{
          bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          left: 'max(0.75rem, env(safe-area-inset-left))',
        }}
        aria-label="Controles de luzes, piscas e direção"
      >
        {/* Single Floating Row: Pisca Esq · Pisca Dir · Luzes (Médios/Máx) · 4 Piscas · Espelhos (NO outer card!) */}
        <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {/* Pisca Esquerdo */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onToggleLeftBlinker();
            }}
            title="Pisca Esquerdo (Tecla Q)"
            aria-label="Pisca Esquerdo"
            aria-pressed={blinkerLeft}
            className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
              blinkerLeft && blinkerPulseOn
                ? 'bg-amber-400 text-slate-950 border-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.95)]'
                : blinkerLeft
                  ? 'bg-amber-600 text-amber-50 border-amber-300 shadow-[0_0_12px_rgba(217,119,6,0.7)]'
                  : 'bg-slate-950/85 text-amber-300 border-white/25 hover:bg-slate-900'
            }`}
          >
            <AutoBlinkerIcon dir="left" active={blinkerLeft} className="w-[20px] h-[18px] sm:w-[22px] sm:h-[20px] pointer-events-none" />
          </button>

          {/* Pisca Direito */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onToggleRightBlinker();
            }}
            title="Pisca Direito (Tecla E)"
            aria-label="Pisca Direito"
            aria-pressed={blinkerRight}
            className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
              blinkerRight && blinkerPulseOn
                ? 'bg-amber-400 text-slate-950 border-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.95)]'
                : blinkerRight
                  ? 'bg-amber-600 text-amber-50 border-amber-300 shadow-[0_0_12px_rgba(217,119,6,0.7)]'
                  : 'bg-slate-950/85 text-amber-300 border-white/25 hover:bg-slate-900'
            }`}
          >
            <AutoBlinkerIcon dir="right" active={blinkerRight} className="w-[20px] h-[18px] sm:w-[22px] sm:h-[20px] pointer-events-none" />
          </button>

          {/* Luzes / Faróis (Desligado -> Médios verde carregado -> Máximos azul carregado) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onCycleHeadlights();
            }}
            title={HEADLIGHT_TITLES[headlightMode]}
            aria-label={HEADLIGHT_TITLES[headlightMode]}
            aria-pressed={headlightMode !== 'off'}
            className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
              headlightMode === 'dipped'
                ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.9)]'
                : headlightMode === 'high'
                  ? 'bg-blue-600 text-white border-sky-200 shadow-[0_0_18px_rgba(37,99,235,0.95)]'
                  : mandatoryLightsActive
                    ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.85)]'
                    : 'bg-slate-950/85 text-slate-100 border-white/25 hover:bg-slate-900'
            }`}
          >
            <AutoHeadlightIcon mode={headlightMode} className="w-[18px] h-[18px] sm:w-5 sm:h-5 pointer-events-none" />
          </button>

          {/* 4 Piscas de Emergência (Double Warning Triangle) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onToggleHazardLights();
            }}
            title="4 Piscas de Perigo (Tecla X)"
            aria-label="4 Piscas de Perigo"
            aria-pressed={hazardLights}
            className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
              hazardLights && blinkerPulseOn
                ? 'bg-rose-600 text-white border-rose-200 shadow-[0_0_18px_rgba(225,29,72,0.95)]'
                : hazardLights
                  ? 'bg-rose-800 text-rose-100 border-rose-400 shadow-[0_0_12px_rgba(159,18,57,0.7)]'
                  : 'bg-slate-950/85 text-rose-400 border-white/25 hover:bg-slate-900'
            }`}
          >
            <AutoHazardIcon className="w-[18px] h-[18px] sm:w-5 sm:h-5 pointer-events-none" />
          </button>

          {/* Retrovisor & Espelhos Laterais (Esquerdo / Central / Direito) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              onToggleMirrors();
            }}
            title={
              mirrorHudMode !== 'off'
                ? 'Ocultar retrovisor e espelhos laterais (Tecla K)'
                : 'Mostrar retrovisor e espelhos esquerdo/direito (Tecla K)'
            }
            aria-label="Retrovisor e espelhos laterais"
            aria-pressed={mirrorHudMode !== 'off'}
            className={`relative w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full flex items-center justify-center border-2 transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
              mirrorHudMode !== 'off'
                ? 'bg-sky-500 text-slate-950 border-sky-200 shadow-[0_0_18px_rgba(14,165,233,0.95)]'
                : blindSpotLeft || blindSpotRight
                  ? 'bg-slate-950/90 text-amber-300 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.65)]'
                  : 'bg-slate-950/85 text-sky-300 border-white/25 hover:bg-slate-900'
            }`}
          >
            <AutoMirrorsIcon active={mirrorHudMode !== 'off'} className="w-[20px] h-[18px] sm:w-[22px] sm:h-[20px] pointer-events-none" />
          </button>
        </div>

        {/* Row 3: Steering Input — Matching Left/Right Automotive Buttons (same height & style as Brake/Gas) OR Optional Tactile Wheel */}
        {steeringStyle === 'wheel' ? (
          <div
            role="slider"
            aria-label="Volante tátil"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(-steeringAngle * 100)}
            onPointerDown={handleWheelPointerDown}
            onPointerMove={handleWheelPointerMove}
            onPointerUp={releaseWheel}
            onPointerCancel={releaseWheel}
            onLostPointerCapture={releaseWheel}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative self-start pointer-events-auto w-[104px] h-[104px] lg:w-[132px] lg:h-[132px] rounded-full border-2 flex items-center justify-center shadow-2xl backdrop-blur-md transition-colors touch-none select-none cursor-grab active:cursor-grabbing ${
              wheelDragging
                ? 'border-sky-400/85 bg-slate-950/85'
                : 'border-white/18 bg-slate-950/72'
            }`}
          >
            <ChevronLeft className="absolute left-1.5 w-3.5 h-3.5 text-slate-400/70 pointer-events-none" />
            <ChevronRight className="absolute right-1.5 w-3.5 h-3.5 text-slate-400/70 pointer-events-none" />

            <svg
              viewBox="0 0 120 120"
              className="w-[88px] h-[88px] lg:w-[114px] lg:h-[114px] pointer-events-none will-change-transform"
              style={{
                transform: `rotate(${wheelDeg.toFixed(1)}deg)`,
                transition: wheelDragging ? 'none' : 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={wheelDragging ? '#38bdf8' : '#cbd5e1'}
                strokeWidth="11"
                strokeOpacity={wheelDragging ? '0.95' : '0.82'}
              />
              <circle cx="60" cy="60" r="42" fill="none" stroke="#0f172a" strokeWidth="2" />
              <rect x="57" y="6" width="6" height="12" rx="2" fill="#38bdf8" />
              <path
                d="M17 58 L46 58 L46 66 L17 66 Z M74 58 L103 58 L103 66 L74 66 Z M55 72 L65 72 L65 104 L55 104 Z"
                fill="#475569"
              />
              <circle cx="60" cy="62" r="15" fill="#1e293b" stroke="#64748b" strokeWidth="2.5" />
              <circle cx="60" cy="62" r="5" fill="#38bdf8" fillOpacity="0.85" />
            </svg>
          </div>
        ) : (
          <div
            className="pointer-events-auto flex items-end gap-1.5 lg:gap-2 p-1.5 lg:p-2 rounded-xl border border-white/12 shadow-2xl backdrop-blur-md"
            style={{ backgroundColor: 'rgba(11, 15, 23, 0.84)' }}
          >
            {/* Virar à Esquerda — Identical height, width & automotive card design as Brake/Accelerate */}
            <button
              type="button"
              {...bindHold('left')}
              title="Virar à Esquerda (Tecla A ou ←)"
              aria-label="Virar à Esquerda"
              className={`relative w-[64px] sm:w-[70px] lg:w-[74px] h-[58px] lg:h-[94px] rounded-lg border flex flex-col items-center justify-between py-1.5 lg:py-2 px-1.5 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
                steeringLeftActive
                  ? 'bg-sky-500/90 border-sky-200 text-white scale-[0.96]'
                  : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-sky-400/50 hover:bg-[#1c2333]'
              }`}
            >
              <div
                className="absolute bottom-0 left-0 right-0 bg-sky-300/45 transition-all duration-75 pointer-events-none"
                style={{ height: steeringLeftActive ? `${Math.round(steerIntensity * 100)}%` : '0%' }}
              />
              <span className="relative z-10 font-mono-num text-[8.5px] lg:text-[9px] font-bold text-sky-200 leading-none">
                <span className="hidden lg:inline">A / ←</span>
                <span className="lg:hidden">ESQ</span>
              </span>
              <ChevronLeft className="relative z-10 w-5 h-5 lg:w-6 lg:h-6 shrink-0" />
              <span className="relative z-10 font-display text-[10.5px] lg:text-xs font-bold tracking-wide leading-none">
                Virar
              </span>
            </button>

            {/* Virar à Direita — Identical height, width & automotive card design as Brake/Accelerate */}
            <button
              type="button"
              {...bindHold('right')}
              title="Virar à Direita (Tecla D ou →)"
              aria-label="Virar à Direita"
              className={`relative w-[64px] sm:w-[70px] lg:w-[74px] h-[58px] lg:h-[94px] rounded-lg border flex flex-col items-center justify-between py-1.5 lg:py-2 px-1.5 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
                steeringRightActive
                  ? 'bg-sky-500/90 border-sky-200 text-white scale-[0.96]'
                  : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-sky-400/50 hover:bg-[#1c2333]'
              }`}
            >
              <div
                className="absolute bottom-0 left-0 right-0 bg-sky-300/45 transition-all duration-75 pointer-events-none"
                style={{ height: steeringRightActive ? `${Math.round(steerIntensity * 100)}%` : '0%' }}
              />
              <span className="relative z-10 font-mono-num text-[8.5px] lg:text-[9px] font-bold text-sky-200 leading-none">
                <span className="hidden lg:inline">D / →</span>
                <span className="lg:hidden">DIR</span>
              </span>
              <ChevronRight className="relative z-10 w-5 h-5 lg:w-6 lg:h-6 shrink-0" />
              <span className="relative z-10 font-display text-[10.5px] lg:text-xs font-bold tracking-wide leading-none">
                Virar
              </span>
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM-RIGHT THUMB ZONE: Manual Shifter + Compact Same-Height Pedals (Embreagem / Travar / Acelerar) */}
      <div
        className="fixed z-30 flex flex-col items-end gap-1.5 lg:gap-2 pointer-events-none select-none touch-none"
        style={{
          bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          right: 'max(0.75rem, env(safe-area-inset-right))',
        }}
        aria-label="Pedais e caixa de velocidades"
      >
        {transmissionMode === 'automatic' ? (
          <div className="pointer-events-auto flex items-center gap-1.5" aria-label="Seletor de marcha automática">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onShiftUp();
              }}
              title="Drive — Avançar (Tecla U)"
              aria-label="Drive (Avançar)"
              aria-pressed={gear !== 'R'}
              className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full border-2 font-display text-xs font-extrabold flex items-center justify-center transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
                gear !== 'R'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.85)]'
                  : 'bg-slate-950/88 text-slate-200 border-white/25 hover:bg-slate-900'
              }`}
            >
              D
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onShiftDown();
              }}
              title="Marcha-Atrás (Tecla J)"
              aria-label="Marcha-Atrás"
              aria-pressed={gear === 'R'}
              className={`w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full border-2 font-display text-xs font-extrabold flex items-center justify-center transition-all cursor-pointer active:scale-90 drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] ${
                gear === 'R'
                  ? 'bg-amber-400 text-slate-950 border-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.95)]'
                  : 'bg-slate-950/88 text-amber-300 border-white/25 hover:bg-slate-900'
              }`}
            >
              R
            </button>
          </div>
        ) : (
          <div
            className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl border border-white/12 shadow-xl backdrop-blur-md"
            style={{ backgroundColor: 'rgba(11, 15, 23, 0.88)' }}
          >
            {engineStalled && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic([15, 25, 15]);
                  onStartEngine();
                }}
                title="Ligar Motor (Tecla I)"
                className="min-h-[38px] lg:min-h-[44px] flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap active:scale-95"
              >
                <Power className="w-4 h-4" />
                <span>Ligar</span>
                <span className="hidden lg:inline font-mono-num">(I)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onShiftDown();
              }}
              title="Reduzir Mudança (Tecla J ou ,)"
              aria-label="Reduzir Mudança"
              className={`min-h-[38px] lg:min-h-[44px] min-w-[40px] lg:min-w-[44px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
                shiftHint === 'down'
                  ? 'bg-amber-500 border-amber-200 text-slate-950'
                  : 'bg-white/8 border-white/15 text-slate-200 hover:bg-white/15'
              }`}
            >
              <ChevronDown className="w-4 h-4" />
              <span className="hidden lg:inline font-mono-num">J</span>
            </button>

            <div className="px-1.5 py-0.5 text-center min-w-[36px]">
              <div className="text-[8.5px] text-slate-400 leading-none">Marcha</div>
              <div className="font-display text-sm lg:text-base font-bold text-sky-400 tabular-nums leading-tight">
                {gear}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onShiftUp();
              }}
              title="Subir Mudança (Tecla U ou .)"
              aria-label="Subir Mudança"
              className={`min-h-[38px] lg:min-h-[44px] min-w-[40px] lg:min-w-[44px] flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
                shiftHint === 'up'
                  ? 'bg-sky-500 border-sky-200 text-slate-950'
                  : 'bg-white/8 border-white/15 text-slate-200 hover:bg-white/15'
              }`}
            >
              <span className="hidden lg:inline font-mono-num">U</span>
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          className="pointer-events-auto flex items-end gap-1.5 lg:gap-2 p-1.5 lg:p-2 rounded-xl border border-white/12 shadow-2xl backdrop-blur-md"
          style={{ backgroundColor: 'rgba(11, 15, 23, 0.84)' }}
          aria-label="Pedais de condução"
        >
          {/* Embreagem (Clutch Pedal — visible in Manual mode) */}
          {transmissionMode === 'manual' && (
            <button
              type="button"
              {...bindHold('clutch')}
              title="Embreagem (Tecla Shift)"
              aria-label="Embreagem"
              className={`relative w-[54px] sm:w-[62px] lg:w-[66px] h-[58px] lg:h-[92px] rounded-lg border flex flex-col items-center justify-between py-1.5 lg:py-2 px-1 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
                clutchActive
                  ? 'bg-amber-500/90 border-amber-200 text-slate-950 scale-[0.96]'
                  : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-amber-400/50 hover:bg-[#1c2333]'
              }`}
            >
              <div
                className="absolute bottom-0 left-0 right-0 bg-amber-300/45 transition-all duration-75 pointer-events-none"
                style={{ height: `${Math.round(Math.min(1, clutchLevel) * 100)}%` }}
              />
              <span className={`relative z-10 font-mono-num text-[8.5px] lg:text-[9px] font-bold leading-none ${clutchActive ? 'text-slate-950' : 'text-amber-300'}`}>
                <span className="hidden lg:inline">SHIFT</span>
                <span className="lg:hidden">EMB</span>
              </span>
              <div className="relative z-10 w-6 lg:w-7 flex flex-col gap-1 lg:gap-1.5 opacity-85 pointer-events-none">
                <span className={`h-0.5 lg:h-1 rounded-full ${clutchActive ? 'bg-slate-950' : 'bg-slate-500'}`} />
                <span className={`h-0.5 lg:h-1 rounded-full ${clutchActive ? 'bg-slate-950' : 'bg-slate-500'}`} />
                <span className={`hidden lg:block h-1 rounded-full ${clutchActive ? 'bg-slate-950' : 'bg-slate-500'}`} />
              </div>
              <span className="relative z-10 font-display text-[10px] lg:text-[11px] font-bold tracking-wide leading-none">
                Embr.
              </span>
            </button>
          )}

          {/* Travar (Brake Pedal — compact 58px height on mobile matching left steering buttons) */}
          <button
            type="button"
            {...bindHold('down')}
            title="Travar / Marcha-atrás (Tecla S ou ↓)"
            aria-label="Travar"
            className={`relative w-[62px] sm:w-[70px] lg:w-[74px] h-[58px] lg:h-[94px] rounded-lg border flex flex-col items-center justify-between py-1.5 lg:py-2 px-1.5 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
              brakeActive
                ? 'bg-rose-600/90 border-rose-200 text-white scale-[0.96]'
                : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-rose-400/50 hover:bg-[#1c2333]'
            }`}
          >
            <div
              className="absolute bottom-0 left-0 right-0 bg-rose-400/45 transition-all duration-75 pointer-events-none"
              style={{ height: `${Math.round(Math.min(1, brake) * 100)}%` }}
            />
            <span className={`relative z-10 font-mono-num text-[8.5px] lg:text-[9px] font-bold leading-none ${brakeActive ? 'text-white' : 'text-rose-300'}`}>
              <span className="hidden lg:inline">S / ↓</span>
              <span className="lg:hidden">FREIO</span>
            </span>
            <div className="relative z-10 w-7 lg:w-9 flex flex-col gap-1 lg:gap-1.5 opacity-85 pointer-events-none">
              <span className={`h-0.5 lg:h-1 rounded-full ${brakeActive ? 'bg-white' : 'bg-slate-500'}`} />
              <span className={`h-0.5 lg:h-1 rounded-full ${brakeActive ? 'bg-white' : 'bg-slate-500'}`} />
              <span className={`hidden lg:block h-1 rounded-full ${brakeActive ? 'bg-white' : 'bg-slate-500'}`} />
            </div>
            <span className="relative z-10 font-display text-[10.5px] lg:text-xs font-bold tracking-wide leading-none">
              Travar
            </span>
          </button>

          {/* Acelerar (Accelerator Pedal — compact 58px height on mobile matching left steering buttons) */}
          <button
            type="button"
            {...bindHold('up')}
            title="Acelerar (Tecla W ou ↑)"
            aria-label="Acelerar"
            className={`relative w-[64px] sm:w-[72px] lg:w-[76px] h-[58px] lg:h-[110px] rounded-lg border flex flex-col items-center justify-between py-1.5 lg:py-2.5 px-1.5 overflow-hidden transition-transform cursor-pointer select-none touch-none ${
              throttleActive
                ? 'bg-emerald-600/90 border-emerald-200 text-white scale-[0.96]'
                : 'bg-[#161c28] border-white/15 text-slate-200 hover:border-emerald-400/50 hover:bg-[#1c2333]'
            }`}
          >
            <div
              className="absolute bottom-0 left-0 right-0 bg-emerald-400/45 transition-all duration-75 pointer-events-none"
              style={{ height: `${Math.round(Math.min(1, throttle) * 100)}%` }}
            />
            <span className={`relative z-10 font-mono-num text-[8.5px] lg:text-[9px] font-bold leading-none ${throttleActive ? 'text-white' : 'text-emerald-300'}`}>
              <span className="hidden lg:inline">W / ↑</span>
              <span className="lg:hidden">GÁS</span>
            </span>
            <div className="relative z-10 w-7 lg:w-8 flex flex-col gap-1 lg:gap-1.5 opacity-85 pointer-events-none">
              <span className={`h-0.5 lg:h-1 rounded-full ${throttleActive ? 'bg-white' : 'bg-slate-500'}`} />
              <span className={`h-0.5 lg:h-1 rounded-full ${throttleActive ? 'bg-white' : 'bg-slate-500'}`} />
              <span className={`hidden lg:block h-1 rounded-full ${throttleActive ? 'bg-white' : 'bg-slate-500'}`} />
              <span className={`hidden lg:block h-1 rounded-full ${throttleActive ? 'bg-white' : 'bg-slate-500'}`} />
            </div>
            <span className="relative z-10 font-display text-[10.5px] lg:text-xs font-bold tracking-wide leading-none">
              {gear === 'R' ? 'Recuar' : 'Acelerar'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
};
