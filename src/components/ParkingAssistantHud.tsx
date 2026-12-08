import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  ParkingSquare,
  Square,
} from 'lucide-react';
import type { ParkingAssistSnapshot } from '../game/types';

interface ParkingAssistantHudProps {
  assist: ParkingAssistSnapshot;
  topOffsetClass?: string;
  compact?: boolean;
  onToggleGuides: () => void;
}

export const ParkingAssistantHud: React.FC<ParkingAssistantHudProps> = ({
  assist,
  topOffsetClass = 'top-4',
  compact = false,
  onToggleGuides,
}) => {
  const isAligned = assist.phase === 'aligned_stop' || assist.phase === 'parked';

  const borderClass = isAligned
    ? 'border-emerald-400/55'
    : !assist.checks.blinkerRight
      ? 'border-amber-400/50'
      : 'border-sky-400/45';

  const alignColor =
    assist.alignmentPct >= 82
      ? 'text-emerald-400'
      : assist.alignmentPct >= 55
        ? 'text-sky-300'
        : 'text-amber-300';

  const alignBarColor =
    assist.alignmentPct >= 82
      ? 'bg-emerald-400'
      : assist.alignmentPct >= 55
        ? 'bg-sky-400'
        : 'bg-amber-400';

  const SteeringIcon =
    assist.steeringAdvice === 'left'
      ? ArrowLeft
      : assist.steeringAdvice === 'right'
        ? ArrowRight
        : assist.steeringAdvice === 'stop'
          ? Square
          : ArrowUp;

  const steeringIconColor =
    assist.steeringAdvice === 'stop'
      ? 'text-emerald-400'
      : assist.steeringAdvice === 'left' || assist.steeringAdvice === 'right'
        ? 'text-amber-300'
        : 'text-sky-300';

  const checksList = [
    {
      label: 'Pisca direito (E)',
      shortLabel: 'Pisca',
      ok: assist.checks.blinkerRight,
      value: assist.checks.blinkerRight ? 'Ativo' : 'Ligar E',
    },
    {
      label: 'Dentro da baía',
      shortLabel: 'Baía',
      ok: assist.checks.insideLines,
      value: `${Math.abs(assist.lateralOffsetCm)} cm`,
    },
    {
      label: 'Paralelo ao passeio',
      shortLabel: 'Paralelo',
      ok: assist.checks.parallelAngle,
      value: `${assist.headingErrorDeg > 0 ? '+' : ''}${assist.headingErrorDeg}°`,
    },
    {
      label: 'Imobilização',
      shortLabel: 'Parar',
      ok: assist.checks.lowSpeedOrStopped,
      value: assist.completed ? 'Validado' : assist.checks.lowSpeedOrStopped ? 'OK' : 'Abrandar',
    },
  ];

  // Sleek 2-row horizontal compact card for mobile (< lg) — never blocks the 3D roadway
  if (compact) {
    return (
      <aside
        aria-label="Assistente de Estacionamento"
        className={`w-full rounded-xl border ${borderClass} shadow-lg pointer-events-auto select-none overflow-hidden backdrop-blur-md px-3 py-2`}
        style={{ backgroundColor: 'rgba(11, 15, 23, 0.88)' }}
      >
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-white/8 border border-white/10 shrink-0">
            <SteeringIcon className={`w-3.5 h-3.5 ${steeringIconColor}`} />
          </div>
          <p className="text-[11.5px] font-medium text-slate-100 leading-tight flex-1 min-w-0 line-clamp-2">
            {assist.instruction}
          </p>
          <span className={`font-mono-num text-xs font-bold shrink-0 ${alignColor}`}>
            {assist.alignmentPct}%
          </span>
          <button
            type="button"
            onClick={onToggleGuides}
            aria-label={assist.enabled ? 'Ocultar guias' : 'Mostrar guias'}
            className={`p-1.5 rounded-md border shrink-0 cursor-pointer ${
              assist.enabled
                ? 'bg-sky-500/18 border-sky-400/45 text-sky-300'
                : 'bg-white/6 border-white/10 text-slate-400'
            }`}
          >
            {assist.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Thin alignment gauge + inline 4-point checklist */}
        <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden mt-1.5">
          <div
            className={`h-full ${alignBarColor} transition-all duration-100`}
            style={{ width: `${assist.alignmentPct}%` }}
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
          {checksList.map((item) => (
            <div key={item.shortLabel} className="flex items-center gap-1 min-w-0">
              {item.ok ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              ) : (
                <Circle className="w-3 h-3 text-slate-500 shrink-0" />
              )}
              <span className={item.ok ? 'text-emerald-200 font-medium' : 'text-slate-400'}>
                {item.shortLabel}
              </span>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Assistente de Estacionamento"
      className={`fixed ${topOffsetClass} right-4 z-20 w-[min(286px,82vw)] rounded-xl border ${borderClass} shadow-2xl pointer-events-auto select-none overflow-hidden transition-colors duration-150`}
      style={{ backgroundColor: 'rgba(11, 15, 23, 0.91)' }}
    >
      {/* Header row: title + live alignment % + 3D floor-guides toggle */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <ParkingSquare className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              Assistente de Estacionamento
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {assist.zoneLabel}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleGuides}
          title={
            assist.enabled
              ? 'Ocultar trajetórias luminosas no pavimento'
              : 'Mostrar trajetórias luminosas no pavimento'
          }
          aria-label={
            assist.enabled
              ? 'Ocultar trajetórias luminosas no pavimento'
              : 'Mostrar trajetórias luminosas no pavimento'
          }
          className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
            assist.enabled
              ? 'bg-sky-500/18 border-sky-400/45 text-sky-300 hover:bg-sky-500/25'
              : 'bg-white/5 border-white/12 text-slate-400 hover:text-white'
          }`}
        >
          {assist.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Active directional instruction + alignment gauge */}
      <div className="px-3.5 py-2.5">
        <div className="flex items-start gap-2">
          <div className="mt-0.5 p-1.5 rounded-lg bg-white/6 border border-white/10 shrink-0">
            <SteeringIcon className={`w-4 h-4 ${steeringIconColor}`} />
          </div>
          <p className="text-xs font-medium text-slate-100 leading-snug">
            {assist.instruction}
          </p>
        </div>

        {/* Alignment meter */}
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Alinhamento na baía</span>
            <span className={`font-mono-num font-bold ${alignColor}`}>
              {assist.alignmentPct}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full ${alignBarColor} transition-all duration-100`}
              style={{ width: `${assist.alignmentPct}%` }}
            />
          </div>
        </div>

        {/* Hold-to-confirm progress bar when stopped inside bay */}
        {assist.holdProgress > 0 && !assist.completed && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-[11px] text-emerald-300">
              <span>A confirmar estacionamento</span>
              <span className="font-mono-num font-semibold">
                {Math.round(assist.holdProgress * 100)}%
              </span>
            </div>
            <div className="w-full h-1.5 bg-white/12 rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-emerald-400 transition-all duration-75"
                style={{ width: `${Math.round(assist.holdProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Normative 4-point checklist (unboxed typography, zero pill clutter) */}
        <div className="mt-2.5 pt-2 border-t border-white/8 space-y-1.5">
          {checksList.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                <span className={item.ok ? 'text-slate-200' : 'text-slate-400'}>
                  {item.label}
                </span>
              </div>
              <span
                className={`font-mono-num shrink-0 ${
                  item.ok ? 'text-emerald-300 font-medium' : 'text-slate-400'
                }`}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>

        {/* Subtle floor legend */}
        {assist.enabled && (
          <div className="mt-2.5 pt-2 border-t border-white/8 flex items-center justify-between text-[10.5px] text-slate-400">
            <span>Guias no chão</span>
            <span>Azul: ideal · Amarelo: direção</span>
          </div>
        )}
      </div>
    </aside>
  );
};
