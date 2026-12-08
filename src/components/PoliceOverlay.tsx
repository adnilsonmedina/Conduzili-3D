import React from 'react';
import {
  AlertOctagon,
  FileWarning,
  Film,
  Home,
  RotateCcw,
  ShieldAlert,
  Star,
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
  // 1. FULL ARREST + TOW TRUCK IMPOUND SEQUENCE
  if (arrest) {
    if (!arrest.isGameOver) {
      return (
        <div
          className="fixed inset-x-0 top-0 z-40 flex justify-center lg:justify-end pointer-events-none px-3 lg:px-4"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div
            className="w-full max-w-[360px] rounded-2xl border border-white/14 shadow-[0_14px_34px_rgba(0,0,0,0.48)] backdrop-blur-xl overflow-hidden"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.88)' }}
          >
            {/* Slim Red / White / Blue Police Accent Bar */}
            <div className="h-[2px] w-full flex">
              <div className="flex-1 bg-rose-500" />
              <div className="w-8 bg-slate-100" />
              <div className="flex-1 bg-blue-500" />
            </div>

            <div className="px-3.5 py-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-rose-500/18 border border-rose-400/35 flex items-center justify-center shrink-0">
                {arrest.towTruckActive ? (
                  <Truck className="w-4 h-4 text-amber-300" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold tracking-wide uppercase text-rose-300 truncate">
                    {arrest.towTruckActive ? 'Reboque' : 'Detenção'} · {arrest.countryCode}
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-amber-300 shrink-0">
                    {arrest.fineFormatted}
                  </span>
                </div>
                <div className="text-[12.5px] font-semibold text-white truncate leading-snug mt-0.5">
                  {arrest.infractionTitle}
                </div>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="text-[11px] text-slate-300 truncate">
                    {arrest.stageLabel}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0" aria-label="Nível de infração">
                    {[1, 2, 3].map((idx) => (
                      <Star
                        key={idx}
                        className={`w-3 h-3 ${
                          idx <= arrest.wantedStars
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-600'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // MOBILE-ADAPTED "GAME OVER · CONDUTOR DETIDO · VEÍCULO REBOCADO" MODAL
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        style={{
          backgroundColor: 'rgba(6, 9, 16, 0.76)',
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="w-full max-w-[360px] sm:max-w-lg max-h-[calc(100dvh-1.5rem)] rounded-2xl border border-rose-500/45 shadow-2xl overflow-hidden flex flex-col"
          style={{ backgroundColor: 'rgba(11, 15, 24, 0.97)' }}
        >
          {/* Red / Blue Police Strobe Header Strip */}
          <div className="h-1.5 w-full flex shrink-0">
            <div className="flex-1 bg-rose-600" />
            <div className="w-10 bg-white" />
            <div className="flex-1 bg-blue-600" />
          </div>

          {/* Scrollable Body for small mobile screens */}
          <div className="p-4 sm:p-6 text-center overflow-y-auto overscroll-contain flex-1 min-h-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-600/20 border border-rose-500/40 text-rose-300 text-[10px] sm:text-xs font-bold tracking-wider uppercase">
              <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
              <span>CONDUTOR DETIDO · VEÍCULO REBOCADO</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-white mt-2.5 leading-none">
              GAME OVER
            </h1>

            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
              {arrest.officerName} ({arrest.officerBadge}) efetuou a detenção e apreendeu o veículo
              segundo o Código da Estrada de {arrest.countryName}.
            </p>

            {/* Official Detention & Impound Details */}
            <div className="mt-3.5 sm:mt-4 rounded-xl bg-[#0d1320] border border-white/10 p-3 sm:p-4 text-left space-y-2">
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Infração Grave
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-rose-300 mt-0.5 leading-snug">
                    {arrest.infractionTitle}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-snug">
                    {arrest.infractionDetail}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Coima</div>
                  <div className="font-display text-base sm:text-xl font-bold text-amber-300 font-mono-num whitespace-nowrap">
                    {arrest.fineFormatted}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-white/10 space-y-1 text-[11px] sm:text-xs">
                <div className="text-slate-300 leading-snug">
                  <span className="text-slate-400">Base Legal: </span>
                  <span className="text-slate-100 font-medium">{arrest.legalArticle}</span>
                </div>
                <div className="text-rose-300/95 leading-snug">
                  <span className="text-slate-400">Sanção: </span>
                  {arrest.sanctionNote}
                </div>
              </div>
            </div>
          </div>

          {/* Pinned Action Buttons Footer — Always visible & easy to tap on mobile */}
          <div className="px-4 pb-4 pt-2.5 sm:px-6 sm:pb-5 border-t border-white/10 bg-[#0b0f18] shrink-0 space-y-2">
            {canReplay && onOpenReplay && (
              <button
                type="button"
                onClick={() => onOpenReplay(arrest.id)}
                className="w-full flex items-center justify-center gap-2 py-2.5 sm:py-3 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>Ver Replay 3D do Erro</span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRestart}
                className="flex items-center justify-center gap-1.5 py-2.5 sm:py-3 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Tentar Novamente</span>
              </button>
              <button
                type="button"
                onClick={onReturnMenu}
                className="flex items-center justify-center gap-1.5 py-2.5 sm:py-3 px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-slate-100 font-display text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Menu</span>
              </button>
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
        <div
          className="fixed inset-x-0 top-0 z-40 flex justify-center lg:justify-end pointer-events-none px-3 lg:px-4"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div
            className="w-full max-w-[360px] rounded-2xl border border-amber-400/35 shadow-[0_14px_34px_rgba(0,0,0,0.48)] backdrop-blur-xl overflow-hidden"
            style={{ backgroundColor: 'rgba(11, 15, 24, 0.88)' }}
          >
            <div className="h-[2px] w-full flex">
              <div className="flex-1 bg-blue-500" />
              <div className="w-8 bg-amber-400" />
              <div className="flex-1 bg-rose-500" />
            </div>
            <div className="px-3.5 py-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/18 border border-amber-400/35 flex items-center justify-center shrink-0">
                <FileWarning className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-amber-300 truncate">
                    Multa · {fine.countryCode}
                  </span>
                  <span className="text-[11px] font-mono-num font-bold text-amber-300 shrink-0">
                    {fine.amountFormatted}
                  </span>
                </div>
                <div className="text-[12.5px] font-semibold text-white truncate leading-snug mt-0.5">
                  {fine.infractionTitle}
                </div>
                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                  {fine.statusText}
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // MOBILE-ADAPTED TRAFFIC FINE MODAL ("AUTO DE CONTRAORDENAÇÃO · MULTA")
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        style={{
          backgroundColor: 'rgba(7, 11, 19, 0.68)',
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          className="w-full max-w-[355px] sm:max-w-md max-h-[calc(100dvh-1.5rem)] rounded-2xl border border-amber-400/45 shadow-2xl overflow-hidden flex flex-col"
          style={{ backgroundColor: 'rgba(14, 19, 30, 0.97)' }}
        >
          {/* Police Brigade Header Strip */}
          <div className="h-1.5 w-full flex shrink-0">
            <div className="flex-1 bg-blue-600" />
            <div className="w-10 bg-amber-400" />
            <div className="flex-1 bg-rose-600" />
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  AUTO DE CONTRAORDENAÇÃO · MULTA
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5 leading-tight">
                  Multa ({fine.countryName})
                </h2>
              </div>
              <div className="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-400/35 text-blue-200 text-[10px] sm:text-[11px] font-mono-num font-semibold shrink-0 whitespace-nowrap">
                {fine.officerBadge}
              </div>
            </div>

            {/* Highlighted Fine Amount Box */}
            <div className="mt-3 rounded-xl bg-[#0a0f1a] border border-amber-400/30 p-3 sm:p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Valor da Coima
                </div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 font-mono-num leading-tight mt-0.5">
                  {fine.amountFormatted}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Penalização</div>
                <div className="font-mono-num text-base sm:text-lg font-bold text-rose-400">
                  -{fine.pointsDeducted} pts
                </div>
              </div>
            </div>

            {/* Ticket Details */}
            <div className="mt-3 space-y-2 text-[11px] sm:text-xs">
              <div className="rounded-lg bg-white/[0.04] border border-white/8 p-2.5 sm:p-3">
                <div className="text-slate-400 text-[10px] uppercase tracking-wider">
                  Infração Registada
                </div>
                <div className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                  {fine.infractionTitle}
                </div>
                <div className="text-slate-300 mt-1 leading-snug">{fine.infractionDetail}</div>
              </div>

              <div className="px-0.5 space-y-1">
                <div className="text-slate-300 leading-snug">
                  <span className="text-slate-400">Base Legal: </span>
                  <span className="text-slate-100 font-medium">{fine.legalArticle}</span>
                </div>
                <div className="text-amber-200/90 leading-snug">
                  <span className="text-slate-400">Sanção: </span>
                  {fine.sanctionNote}
                </div>
              </div>
            </div>
          </div>

          {/* Pinned Pay Fine CTA */}
          <div className="px-4 pb-4 pt-2.5 sm:px-5 sm:pb-5 border-t border-white/10 bg-[#0e131e] shrink-0">
            <button
              type="button"
              onClick={onDismissFine}
              className="w-full py-2.5 sm:py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide transition-colors cursor-pointer"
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
