import React from 'react';
import {
  AlertOctagon,
  FileWarning,
  Film,
  Home,
  Radio,
  RotateCcw,
  ShieldAlert,
  Star,
  TrafficCone,
  Truck,
} from 'lucide-react';
import type { PoliceArrestState, PoliceFineTicket } from '../game/types';

interface PoliceOverlayProps {
  fine: PoliceFineTicket | null;
  arrest: PoliceArrestState | null;
  canReplay?: boolean;
  onOpenReplay?: (focusEventId?: string) => void;
  onDismissFine: () => void;
  onRestart: () => void;
  onReturnMenu: () => void;
}

export const PoliceOverlay: React.FC<PoliceOverlayProps> = ({
  fine,
  arrest,
  canReplay = false,
  onOpenReplay,
  onDismissFine,
  onRestart,
  onReturnMenu,
}) => {
  // 1. FULL GTA ARREST + TOW TRUCK IMPOUND SEQUENCE
  if (arrest) {
    if (!arrest.isGameOver) {
      return (
        <div className="fixed inset-x-0 top-4 z-40 flex flex-col items-center pointer-events-none px-4 gap-2">
          {/* GTA-style Wanted Stars & Split Red/Blue Police Header */}
          <div
            className="w-full max-w-xl rounded-xl border border-white/15 shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.94)' }}
          >
            {/* Alternating Red / Blue Lightbar Accent Strip */}
            <div className="h-1.5 w-full flex">
              <div className="flex-1 bg-rose-600" />
              <div className="w-10 bg-slate-100" />
              <div className="flex-1 bg-blue-600" />
            </div>

            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-rose-600/20 border border-rose-500/45 flex items-center justify-center shrink-0">
                  {arrest.towTruckActive ? (
                    <Truck className="w-5 h-5 text-amber-300" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-rose-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold tracking-wider uppercase text-rose-400 whitespace-nowrap">
                      POLÍCIA DE TRÂNSITO · {arrest.countryCode}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono-num whitespace-nowrap">
                      {arrest.officerBadge}
                    </span>
                    {arrest.roadBlocked && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 rounded whitespace-nowrap">
                        <TrafficCone className="w-3 h-3" />
                        Estrada Interrompida
                      </span>
                    )}
                    {arrest.towTruckActive && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-amber-500/20 border border-amber-400/45 px-1.5 py-0.5 rounded whitespace-nowrap">
                        <Truck className="w-3 h-3" />
                        Reboque Municipal
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5">
                    {arrest.stageLabel}
                  </div>
                </div>
              </div>

              {/* GTA Wanted Stars */}
              <div className="flex items-center gap-1 shrink-0" aria-label="Nível de infração">
                {[1, 2, 3].map((idx) => (
                  <Star
                    key={idx}
                    className={`w-4 h-4 ${
                      idx <= arrest.wantedStars
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Live Officer Voice Communication Strip */}
            {arrest.voiceLine && (
              <div className="px-4 py-2 bg-blue-950/55 border-t border-white/10 flex items-start gap-2.5 text-xs text-slate-100">
                <Radio className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  <span className="font-semibold text-sky-300">{arrest.officerName}: </span>
                  “{arrest.voiceLine}”
                </p>
              </div>
            )}

            <div className="px-4 py-1.5 bg-white/[0.04] border-t border-white/8 flex items-center justify-between gap-3 text-[11px] text-slate-300">
              <span className="truncate">
                <strong className="text-rose-300">{arrest.infractionTitle}</strong>
                {arrest.roadBlocked ? ` · Trânsito parado por ${arrest.trafficOfficerName}` : ''}
              </span>
              <span className="font-mono-num text-amber-300 shrink-0 whitespace-nowrap">
                {arrest.fineFormatted}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // GTA "GAME OVER · CONDUTOR DETIDO · VEÍCULO REBOCADO" CINEMATIC OVERLAY
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(6, 9, 16, 0.72)' }}
      >
        <div
          className="w-full max-w-lg rounded-2xl border border-rose-500/40 shadow-2xl overflow-hidden"
          style={{ backgroundColor: 'rgba(11, 15, 24, 0.96)' }}
        >
          {/* Red / Blue Police Strobe Header Strip */}
          <div className="h-2 w-full flex">
            <div className="flex-1 bg-rose-600" />
            <div className="w-12 bg-white" />
            <div className="flex-1 bg-blue-600" />
          </div>

          <div className="p-6 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold tracking-widest uppercase">
              <AlertOctagon className="w-3.5 h-3.5" />
              CONDUTOR DETIDO · VEÍCULO REBOCADO
            </div>

            <h1 className="font-display text-5xl sm:text-6xl font-black tracking-tight text-white mt-3 leading-none">
              GAME OVER
            </h1>

            <p className="text-sm text-slate-300 mt-2">
              {arrest.officerName} ({arrest.officerBadge}) e {arrest.trafficOfficerName} interromperam a via,
              efetuaram a detenção e apreenderam o veículo pelo reboque municipal segundo o Código da Estrada de{' '}
              {arrest.countryName}.
            </p>

            {/* Official Detention & Impound Details */}
            <div className="mt-5 rounded-xl bg-[#0d1320] border border-white/10 p-4 text-left space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Infração Grave / Crime Rodoviário
                  </div>
                  <div className="text-sm font-bold text-rose-300 mt-0.5">
                    {arrest.infractionTitle}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">{arrest.infractionDetail}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Coima Base</div>
                  <div className="font-display text-xl font-bold text-amber-300 font-mono-num whitespace-nowrap">
                    {arrest.fineFormatted}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-white/10 space-y-1 text-xs">
                <div className="text-slate-300">
                  <span className="text-slate-400">Enquadramento: </span>
                  <span className="text-slate-100 font-medium">{arrest.legalArticle}</span>
                </div>
                <div className="text-amber-300/95">
                  <span className="text-slate-400">Apreensão: </span>
                  Veículo rebocado para parque municipal e condutor conduzido na viatura policial.
                </div>
                <div className="text-rose-300/95">
                  <span className="text-slate-400">Sanção Acessória: </span>
                  {arrest.sanctionNote}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 space-y-2.5">
              {canReplay && onOpenReplay && (
                <button
                  type="button"
                  onClick={() => onOpenReplay(arrest.id)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Film className="w-4 h-4" />
                  Ver Replay 3D do Erro e Como Corrigir
                </button>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tentar Novamente
                </button>
                <button
                  type="button"
                  onClick={onReturnMenu}
                  className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-slate-100 font-display text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Home className="w-4 h-4" />
                  Voltar ao Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. TRAFFIC FINE SEQUENCE (Dual Officers -> Spoken Fine -> Release & Resume Driving)
  if (fine) {
    if (!fine.readyToDismiss) {
      return (
        <div className="fixed inset-x-0 top-4 z-40 flex flex-col items-center pointer-events-none px-4">
          <div
            className="w-full max-w-xl rounded-xl border border-amber-400/35 shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'rgba(11, 15, 24, 0.94)' }}
          >
            <div className="h-1.5 w-full flex">
              <div className="flex-1 bg-blue-600" />
              <div className="w-10 bg-amber-400" />
              <div className="flex-1 bg-rose-600" />
            </div>
            <div className="px-4 py-3 flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <FileWarning className="w-5 h-5 text-amber-300" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 whitespace-nowrap">
                      FISCALIZAÇÃO DE TRÂNSITO · {fine.countryCode}
                    </span>
                    {fine.roadBlocked && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 rounded whitespace-nowrap">
                        <TrafficCone className="w-3 h-3" />
                        Estrada Interrompida
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-400 whitespace-nowrap">
                    {fine.officerBadge}
                  </span>
                </div>
                <div className="text-sm font-semibold text-white truncate mt-0.5">
                  {fine.statusText}
                </div>
              </div>
            </div>

            {fine.voiceLine && (
              <div className="px-4 py-2 bg-amber-500/[0.07] border-t border-white/10 flex items-start gap-2.5 text-xs text-slate-100">
                <Radio className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                <p className="leading-snug">
                  <span className="font-semibold text-amber-300">{fine.officerName}: </span>
                  “{fine.voiceLine}”
                </p>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Official Highway Code Traffic Fine Modal ("AUTO DE CONTRAORDENAÇÃO · MULTA")
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(7, 11, 19, 0.64)' }}
      >
        <div
          className="w-full max-w-md rounded-2xl border border-amber-400/45 shadow-2xl overflow-hidden"
          style={{ backgroundColor: 'rgba(14, 19, 30, 0.97)' }}
        >
          {/* Police Brigade Header Strip */}
          <div className="h-1.5 w-full flex">
            <div className="flex-1 bg-blue-600" />
            <div className="w-10 bg-amber-400" />
            <div className="flex-1 bg-rose-600" />
          </div>

          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  AUTO DE CONTRAORDENAÇÃO · MULTA
                </div>
                <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                  Multa de Trânsito ({fine.countryName})
                </h2>
              </div>
              <div className="px-2.5 py-1 rounded-md bg-blue-500/15 border border-blue-400/35 text-blue-200 text-[11px] font-mono-num font-semibold shrink-0 whitespace-nowrap">
                {fine.officerBadge}
              </div>
            </div>

            {/* Highlighted Fine Amount Box */}
            <div className="mt-4 rounded-xl bg-[#0a0f1a] border border-amber-400/30 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  Valor da Coima / Multa
                </div>
                <div className="font-display text-3xl font-extrabold text-amber-300 font-mono-num leading-tight mt-0.5">
                  {fine.amountFormatted}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Penalização</div>
                <div className="font-mono-num text-lg font-bold text-rose-400">
                  -{fine.pointsDeducted} pts
                </div>
              </div>
            </div>

            {/* Ticket Details */}
            <div className="mt-4 space-y-2.5 text-xs">
              <div className="rounded-lg bg-white/[0.04] border border-white/8 p-3">
                <div className="text-slate-400 text-[11px] uppercase tracking-wider">
                  Infração Registada
                </div>
                <div className="text-sm font-semibold text-white mt-0.5">
                  {fine.infractionTitle}
                </div>
                <div className="text-slate-300 mt-1 leading-relaxed">{fine.infractionDetail}</div>
              </div>

              <div className="px-1 space-y-1">
                <div className="text-slate-300">
                  <span className="text-slate-400">Base Legal: </span>
                  <span className="text-slate-100 font-medium">{fine.legalArticle}</span>
                </div>
                <div className="text-slate-300">
                  <span className="text-slate-400">Agente Autuante: </span>
                  <span className="text-slate-100">{fine.officerName}</span>
                </div>
                <div className="text-slate-300">
                  <span className="text-slate-400">Controlo da Via: </span>
                  <span className="text-slate-100">{fine.trafficOfficerName} (Trânsito suspenso)</span>
                </div>
                <div className="text-amber-200/90">
                  <span className="text-slate-400">Sanção: </span>
                  {fine.sanctionNote}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismissFine}
              className="mt-5 w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold tracking-wide transition-colors cursor-pointer"
            >
              Pagar Multa e Continuar Condução
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
