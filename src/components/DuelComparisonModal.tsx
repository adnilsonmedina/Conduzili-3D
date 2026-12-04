import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Film,
  Loader2,
  Map,
  Play,
  RotateCcw,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  evaluateLocalDuelWinner,
  type ActiveDuelSession,
  type RunRewardOutcome,
} from '../game/competition';

interface DuelComparisonModalProps {
  session: ActiveDuelSession;
  countryName: string;
  canReplay: boolean;
  rewardOutcome: RunRewardOutcome | null;
  top10Saved: boolean;
  top10Saving: boolean;
  top10RankPosition: number | null;
  onStartPlayer2Turn: () => void;
  onOpenReplay: () => void;
  onSaveWinnerToTop10: () => void;
  onRematch: () => void;
  onReturnMenu: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const DuelComparisonModal: React.FC<DuelComparisonModalProps> = ({
  session,
  countryName,
  canReplay,
  rewardOutcome,
  top10Saved,
  top10Saving,
  top10RankPosition,
  onStartPlayer2Turn,
  onOpenReplay,
  onSaveWinnerToTop10,
  onRematch,
  onReturnMenu,
}) => {
  const [showDetails, setShowDetails] = useState(true);
  const p1 = session.player1Result;
  const p2 = session.player2Result;

  // Turn 1 Handoff Screen (Local 1v1 waiting for Player 2)
  if (session.mode === 'local_1v1' && p1 && !p2) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Transição de Turno do Duelo 1v1"
      >
        <div className="w-full max-w-xl bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-white/10 bg-[#0d121d]">
            <div className="flex items-center gap-2 text-xs text-sky-400 font-medium">
              <Swords className="w-4 h-4 shrink-0" />
              <span>
                Duelo 1v1 · {session.routeName} · {countryName}
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-1">
              Turno de {p1.driverName} Concluído
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Agora é a vez de <strong className="text-amber-300">{session.player2Name}</strong> conduzir exatamente o mesmo percurso para decidir o vencedor.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10 border-b border-white/10 bg-[#0d111a]">
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-slate-400">Pontuação</div>
              <div
                className={`font-display text-2xl font-bold tabular-nums mt-0.5 ${
                  p1.passed ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {p1.score}
                <span className="text-xs font-normal text-slate-400 ml-0.5">pts</span>
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-slate-400">Erros Totais</div>
              <div className="font-display text-2xl font-bold tabular-nums text-amber-300 mt-0.5">
                {p1.totalErrors}
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-slate-400">Sinais Cumpridos</div>
              <div className="font-display text-2xl font-bold tabular-nums text-sky-300 mt-0.5">
                {p1.compliantCount}
              </div>
            </div>
            <div className="px-4 py-3.5">
              <div className="text-[11px] text-slate-400">Tempo</div>
              <div className="font-display text-2xl font-bold tabular-nums text-slate-100 mt-0.5">
                {formatDuration(p1.elapsedSec)}
              </div>
            </div>
          </div>

          <div className="p-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onReturnMenu}
                className="px-3.5 py-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancelar Duelo
              </button>
              {canReplay && (
                <button
                  type="button"
                  onClick={onOpenReplay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-semibold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Film className="w-3.5 h-3.5" />
                  Replay de {p1.driverName}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onStartPlayer2Turn}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Iniciar Turno de {session.player2Name}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!p1 || !p2) return null;

  const verdict = evaluateLocalDuelWinner(p1, p2);
  const winnerName =
    verdict.winner === 'p1'
      ? p1.driverName
      : verdict.winner === 'p2'
        ? p2.driverName
        : null;

  const p1Grave = p1.graveErrors + p1.veryGraveErrors;
  const p2Grave = p2.graveErrors + p2.veryGraveErrors;
  const p1Light = p1.minorErrors + p1.mediumErrors;
  const p2Light = p2.minorErrors + p2.mediumErrors;

  const rows: Array<{
    label: string;
    v1: string;
    v2: string;
    better: 'p1' | 'p2' | 'tie';
  }> = [
    {
      label: 'Pontuação Final',
      v1: `${p1.score} / 100`,
      v2: `${p2.score} / 100`,
      better: p1.score === p2.score ? 'tie' : p1.score > p2.score ? 'p1' : 'p2',
    },
    {
      label: 'Estado no Código',
      v1: p1.passed ? 'Aprovado' : 'Reprovado',
      v2: p2.passed ? 'Aprovado' : 'Reprovado',
      better: p1.passed === p2.passed ? 'tie' : p1.passed ? 'p1' : 'p2',
    },
    {
      label: 'Total de Erros',
      v1: String(p1.totalErrors),
      v2: String(p2.totalErrors),
      better: p1.totalErrors === p2.totalErrors ? 'tie' : p1.totalErrors < p2.totalErrors ? 'p1' : 'p2',
    },
    {
      label: 'Graves / Muito Graves',
      v1: String(p1Grave),
      v2: String(p2Grave),
      better: p1Grave === p2Grave ? 'tie' : p1Grave < p2Grave ? 'p1' : 'p2',
    },
    {
      label: 'Faltas Leves / Médias',
      v1: String(p1Light),
      v2: String(p2Light),
      better: p1Light === p2Light ? 'tie' : p1Light < p2Light ? 'p1' : 'p2',
    },
    {
      label: 'Sinais e Regras Cumpridos',
      v1: String(p1.compliantCount),
      v2: String(p2.compliantCount),
      better:
        p1.compliantCount === p2.compliantCount
          ? 'tie'
          : p1.compliantCount > p2.compliantCount
            ? 'p1'
            : 'p2',
    },
    {
      label: 'Tempo de Percurso',
      v1: formatDuration(p1.elapsedSec),
      v2: formatDuration(p2.elapsedSec),
      better:
        Math.abs(p1.elapsedSec - p2.elapsedSec) < 1
          ? 'tie'
          : p1.elapsedSec < p2.elapsedSec
            ? 'p1'
            : 'p2',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Resultado Oficial do Duelo 1v1"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Winner Header */}
        <div className="px-6 py-5 border-b border-white/10 bg-[#0d121d] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>{session.routeName}</span>
              <span aria-hidden="true">·</span>
              <span>{countryName}</span>
              {session.challengeCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-amber-300">
                    Desafio {session.challengeCode}
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3 mt-1.5">
              <Trophy className="w-7 h-7 text-amber-400 shrink-0" />
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {winnerName ? `Vencedor: ${winnerName}` : 'Empate Oficial!'}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">{verdict.reason}</p>
          </div>

          <div className="flex items-center gap-4 text-center">
            <div>
              <div className="text-[11px] text-sky-300 font-medium truncate max-w-[110px]">
                {p1.driverName}
              </div>
              <div className="font-display text-3xl font-bold tabular-nums text-white">
                {p1.score}
              </div>
            </div>
            <span className="text-xs font-bold text-slate-500">VS</span>
            <div>
              <div className="text-[11px] text-amber-300 font-medium truncate max-w-[110px]">
                {p2.driverName}
              </div>
              <div className="font-display text-3xl font-bold tabular-nums text-white">
                {p2.score}
              </div>
            </div>
          </div>
        </div>

        {/* Comparison Table + Rewards Strip */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {showDetails && (
            <div className="rounded-xl border border-white/10 overflow-hidden bg-[#0d111a]">
              <div className="grid grid-cols-3 px-4 py-2.5 border-b border-white/10 text-xs font-semibold text-slate-400 bg-[#0a0e17]">
                <span>Indicador</span>
                <span className="text-center text-sky-300 truncate">{p1.driverName}</span>
                <span className="text-center text-amber-300 truncate">{p2.driverName}</span>
              </div>
              <div className="divide-y divide-white/8">
                {rows.map((row) => (
                  <div key={row.label} className="grid grid-cols-3 items-center px-4 py-2.5 text-xs">
                    <span className="text-slate-300">{row.label}</span>
                    <span
                      className={`text-center font-mono-num font-semibold ${
                        row.better === 'p1' ? 'text-emerald-400' : 'text-slate-200'
                      }`}
                    >
                      {row.v1}
                    </span>
                    <span
                      className={`text-center font-mono-num font-semibold ${
                        row.better === 'p2' ? 'text-emerald-400' : 'text-slate-200'
                      }`}
                    >
                      {row.v2}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rewards Unlocked Summary */}
          {rewardOutcome && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Award className="w-6 h-6 text-amber-300 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-white">
                    Recompensas Ganhas · +{rewardOutcome.xpGained} XP
                    {rewardOutcome.starsEarned > 0 && ` · +${rewardOutcome.starsEarned} Estrelas`}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Patente atual: <strong className="text-amber-300">{rewardOutcome.rank.title}</strong>
                    {rewardOutcome.newlyUnlockedBadges.length > 0 && (
                      <>
                        {' · '}Nova medalha:{' '}
                        <strong className="text-emerald-300">
                          {rewardOutcome.newlyUnlockedBadges.map((b) => b.title).join(', ')}
                        </strong>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-0.5 text-amber-300">
                {[1, 2, 3].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= rewardOutcome.starsEarned ? 'fill-amber-300 text-amber-300' : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Top 10 Registration Feedback */}
          {top10Saved && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {top10RankPosition
                  ? `Resultado registado com sucesso! Posição #${top10RankPosition} no Top 10 Melhores.`
                  : 'Resultado submetido na classificação oficial.'}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 bg-[#0d111a] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onReturnMenu}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Map className="w-4 h-4" />
            Menu Principal
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {canReplay && (
              <button
                type="button"
                onClick={onOpenReplay}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/16 hover:bg-sky-500/26 border border-sky-400/40 text-xs font-semibold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" />
                Ver Replay 3D
              </button>
            )}

            {!top10Saved && (
              <button
                type="button"
                disabled={top10Saving}
                onClick={onSaveWinnerToTop10}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/45 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {top10Saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trophy className="w-3.5 h-3.5" />
                )}
                Registar no Top 10
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowDetails(true);
                onRematch();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revanche
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
