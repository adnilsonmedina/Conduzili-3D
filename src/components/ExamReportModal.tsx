import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Film,
  Loader2,
  Map,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  publishStudentChallenge,
  submitLeaderboardScore,
  unlockTop10BadgeIfNeeded,
  updateSavedDriverName,
  type DriverProfile,
  type RunRewardOutcome,
} from '../game/competition';
import {
  getTrainingFocusCopy,
  requestExamAnalysis,
  type ExamAnalysisDecision,
} from '../game/decisionClient';
import type { CountryCodeConfig, EventSeverity, HudSnapshot, RouteId } from '../game/types';
import { CountryFlagBadge } from './CountryRulesModal';
import { TrafficSignIcon } from './TrafficSignIcon';

interface ExamReportModalProps {
  hud: HudSnapshot;
  routeId: RouteId;
  routeName: string;
  country: CountryCodeConfig;
  driverProfile: DriverProfile;
  rewardOutcome: RunRewardOutcome | null;
  onProfileChange: (next: DriverProfile) => void;
  onOpenLeaderboard?: () => void;
  canReplay?: boolean;
  onOpenReplay?: (focusEventId?: string) => void;
  onRetry: () => void;
  onMenu: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function severityLabel(sev: EventSeverity): string {
  switch (sev) {
    case 'compliant':
      return 'Cumprimento';
    case 'minor':
      return 'Falta Leve';
    case 'medium':
      return 'Falta Média';
    case 'grave':
      return 'Contraordenação Grave';
    case 'very_grave':
      return 'Contraordenação Muito Grave';
  }
}

export const ExamReportModal: React.FC<ExamReportModalProps> = ({
  hud,
  routeId,
  routeName,
  country,
  driverProfile,
  rewardOutcome,
  onProfileChange,
  onOpenLeaderboard,
  canReplay = false,
  onOpenReplay,
  onRetry,
  onMenu,
}) => {
  const chronologicalEvents = [...hud.events].reverse();
  const errorCount = chronologicalEvents.filter((e) => e.severity !== 'compliant').length;
  const [analysis, setAnalysis] = useState<ExamAnalysisDecision | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(true);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Top 10 & Challenge Another Student controls
  const [driverName, setDriverName] = useState(
    driverProfile.driverName && driverProfile.driverName !== 'Condutor'
      ? driverProfile.driverName
      : '',
  );
  const [top10Busy, setTop10Busy] = useState(false);
  const [top10Result, setTop10Result] = useState<{ saved: boolean; rank: number | null; error?: string }>({
    saved: false,
    rank: null,
  });
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [createdChallengeCode, setCreatedChallengeCode] = useState<string | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const countryRef = useRef(country);
  countryRef.current = country;

  const handleRegisterTop10 = async () => {
    const cleanName = driverName.trim();
    if (cleanName.length < 2) {
      setTop10Result({ saved: false, rank: null, error: 'Escreva o seu nome (mín. 2 letras).' });
      return;
    }
    setTop10Busy(true);
    setTop10Result({ saved: false, rank: null });
    try {
      const updatedProfile = updateSavedDriverName(cleanName);
      onProfileChange(updatedProfile);
      const res = await submitLeaderboardScore({
        driverName: cleanName,
        country,
        routeId,
        routeName,
        hud,
        rankTitle: rewardOutcome?.rank.title ?? 'Condutor',
      });
      if (res.rankPosition !== null) {
        onProfileChange(unlockTop10BadgeIfNeeded());
      }
      setTop10Result({ saved: true, rank: res.rankPosition });
    } catch (err) {
      setTop10Result({
        saved: false,
        rank: null,
        error: err instanceof Error ? err.message : 'Erro ao guardar no Top 10.',
      });
    } finally {
      setTop10Busy(false);
    }
  };

  const handlePublishChallenge = async () => {
    if (routeId === 'teacher_custom') {
      setChallengeError('Desafios por código funcionam nos percursos oficiais (Exame, Urbano, Multi-Vias, Via Rápida).');
      return;
    }
    const cleanName = driverName.trim();
    if (cleanName.length < 2) {
      setChallengeError('Escreva o seu nome antes de criar um código de desafio.');
      return;
    }
    setChallengeBusy(true);
    setChallengeError(null);
    try {
      const updatedProfile = updateSavedDriverName(cleanName);
      onProfileChange(updatedProfile);
      const created = await publishStudentChallenge({
        challengerName: cleanName,
        country,
        routeId,
        routeName,
        hud,
      });
      setCreatedChallengeCode(created.code);
    } catch (err) {
      setChallengeError(err instanceof Error ? err.message : 'Não foi possível criar o desafio.');
    } finally {
      setChallengeBusy(false);
    }
  };

  const handleCopyCode = () => {
    if (!createdChallengeCode) return;
    navigator.clipboard?.writeText(createdChallengeCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  useEffect(() => {
    const controller = new AbortController();
    setAnalysisLoading(true);
    setAnalysisError(null);
    requestExamAnalysis(hudRef.current, routeName, countryRef.current, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setAnalysis(res);
          setAnalysisLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setAnalysisError(
          err instanceof Error ? err.message : 'Não foi possível gerar a análise calibrada.',
        );
        setAnalysisLoading(false);
      });
    return () => controller.abort();
  }, [hud.score, hud.events.length, routeName, country.id, retryToken]);

  const trainingCopy = analysis ? getTrainingFocusCopy(analysis.primaryTrainingFocus.choice) : null;
  const readinessPct = analysis ? Math.round(analysis.examReadiness.probability * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Relatório Oficial de Avaliação"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Result Summary Header */}
        <div className="px-6 py-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <CountryFlagBadge colors={country.flagColors} code={country.code} size="sm" />
              <span>{routeName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{(hud.distanceM / 1000).toFixed(2)} km</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Tempo {formatDuration(hud.elapsedSec)}</span>
            </div>
            <div className="flex items-center gap-3 mt-2">
              {hud.passed ? (
                <CheckCircle2 className="w-7 h-7 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-7 h-7 text-rose-400 shrink-0" />
              )}
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {hud.passed ? 'Aprovado no Exame Prático' : 'Reprovado no Exame Prático'}
              </h2>
            </div>
            <p className="text-sm text-slate-300 mt-1.5">
              {hud.passed
                ? `Demonstrou domínio do Código de Estrada de ${country.name}.`
                : hud.disqualifiedReason ?? 'Reveja as contraordenações registadas abaixo e repita o percurso.'}
            </p>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <div className="text-xs text-slate-400">Nota Final</div>
            <div
              className={`font-display text-5xl font-bold tabular-nums leading-none mt-1 ${
                hud.passed ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {hud.score}
              <span className="text-lg font-medium text-slate-400">/100</span>
            </div>
          </div>
        </div>

        {/* Provisional License Notice (CV Manual p. 46: 3-year provisional rule) */}
        {hud.provisionalLicenseAtRisk && (
          <div className="px-6 py-2.5 bg-rose-500/12 border-b border-rose-400/25 flex items-center gap-2.5 text-xs text-rose-200">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Atenção à Carta Provisória ({country.rules.provisionalYears} anos · {country.name}):</strong>{' '}
              Contraordenações Grave ou Muito Grave com inibição de conduzir implicam a caducidade do título provisório.
            </span>
          </div>
        )}

        {/* Clean Unboxed 5-Column Breakdown Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/10 border-b border-white/10 bg-[#0d111a]">
          <div className="px-4 py-3">
            <div className="text-[11px] text-slate-400">Cumprimentos</div>
            <div className="font-display text-xl font-bold text-emerald-400 tabular-nums mt-0.5">
              {hud.counts.compliant}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-slate-400">Leves (-{country.rules.penalties.minor})</div>
            <div className="font-display text-xl font-bold text-amber-300 tabular-nums mt-0.5">
              {hud.counts.minor}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-slate-400">Médias (-{country.rules.penalties.medium})</div>
            <div className="font-display text-xl font-bold text-orange-400 tabular-nums mt-0.5">
              {hud.counts.medium}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-slate-400">Graves (-{country.rules.penalties.grave})</div>
            <div className="font-display text-xl font-bold text-rose-400 tabular-nums mt-0.5">
              {hud.counts.grave}
            </div>
          </div>
          <div className="px-4 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-400">Muito Graves (-{country.rules.penalties.veryGrave})</div>
            <div className="font-display text-xl font-bold text-red-500 tabular-nums mt-0.5">
              {hud.counts.veryGrave}
            </div>
          </div>
        </div>

        {/* Chronological Evaluation Log + Rewards + Top 10 / Challenge + Competence Breakdown */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {/* Rewards Earned + Top 10 & Challenge Another Student Strip */}
          <section className="rounded-xl bg-[#0d121f] border border-white/10 p-4 space-y-3.5">
            {rewardOutcome && (
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <Award className="w-5 h-5 text-amber-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">
                      Recompensas Ganhas · +{rewardOutcome.xpGained} XP
                      {rewardOutcome.starsEarned > 0 && ` · +${rewardOutcome.starsEarned} ★`}
                      {rewardOutcome.leveledUp && (
                        <span className="text-emerald-300 ml-1.5">· Nova Patente!</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Patente: <strong className="text-amber-300">{rewardOutcome.rank.title}</strong>
                      {rewardOutcome.newlyUnlockedBadges.length > 0 && (
                        <>
                          {' · '}Medalha desbloqueada:{' '}
                          <strong className="text-emerald-300">
                            {rewardOutcome.newlyUnlockedBadges.map((b) => b.title).join(', ')}
                          </strong>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-4 h-4 ${
                        n <= rewardOutcome.starsEarned
                          ? 'fill-amber-300 text-amber-300'
                          : 'text-slate-600'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                maxLength={32}
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="O seu nome para o Top 10 / Desafio"
                aria-label="Nome do condutor"
                className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-[#080c14] border border-white/12 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
              />

              <button
                type="button"
                disabled={top10Busy || top10Result.saved}
                onClick={handleRegisterTop10}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 disabled:opacity-60 border border-amber-400/45 text-xs font-semibold text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {top10Busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : top10Result.saved ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Trophy className="w-3.5 h-3.5" />
                )}
                {top10Result.saved ? 'Guardado no Top 10' : 'Registar no Top 10'}
              </button>

              {routeId !== 'teacher_custom' && (
                <button
                  type="button"
                  disabled={challengeBusy || Boolean(createdChallengeCode)}
                  onClick={handlePublishChallenge}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/16 hover:bg-sky-500/26 disabled:opacity-60 border border-sky-400/45 text-xs font-semibold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {challengeBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Swords className="w-3.5 h-3.5" />
                  )}
                  {createdChallengeCode ? 'Desafio Publicado' : 'Desafiar Outro Aluno'}
                </button>
              )}
            </div>

            {top10Result.error && (
              <div className="text-xs text-rose-300">{top10Result.error}</div>
            )}
            {top10Result.saved && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300">
                <span>
                  {top10Result.rank
                    ? `Excelente! Entrou em #${top10Result.rank} na lista oficial dos Top 10 Melhores.`
                    : 'Pontuação registada na classificação oficial.'}
                </span>
                {onOpenLeaderboard && (
                  <button
                    type="button"
                    onClick={onOpenLeaderboard}
                    className="text-sky-300 hover:text-white font-semibold underline cursor-pointer"
                  >
                    Ver Top 10
                  </button>
                )}
              </div>
            )}

            {challengeError && (
              <div className="text-xs text-rose-300">{challengeError}</div>
            )}
            {createdChallengeCode && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-500/12 border border-sky-400/30 text-xs text-sky-100">
                <span>
                  Desafio publicado no mural! Partilhe o código{' '}
                  <strong className="font-mono-num text-amber-300">{createdChallengeCode}</strong>{' '}
                  com outro aluno para tentar bater os seus {hud.score} pts.
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/18 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copiado' : 'Copiar Código'}
                </button>
              </div>
            )}
          </section>

          {/* System-1 Calibrated Driving Competence Evaluation (Laya / Gemini Decisions) */}
          <section
            aria-label="Avaliação Calibrada por Competências"
            className="rounded-xl bg-[#0e1422] border border-white/10 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Avaliação Calibrada por Competências (Código de Estrada)
                </h3>
              </div>
              {analysis && (
                <span className="text-[11px] font-mono-num text-slate-400">
                  {analysis.engine === 'laya-verified'
                    ? 'Motor Laya · Dupla Verificação'
                    : analysis.engine === 'laya'
                      ? 'Motor Laya'
                      : 'Motor Sistema 1'}{' '}
                  · {Math.round(analysis.examReadiness.confidence * 100)}% confiança
                </span>
              )}
            </div>

            {analysisLoading && (
              <div className="mt-3 flex items-center gap-2.5 text-xs text-slate-400 py-2">
                <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                <span>A avaliar competências de condução segundo o Código de Estrada...</span>
              </div>
            )}

            {!analysisLoading && analysisError && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-rose-500/10 border border-rose-400/25 px-3 py-2.5 text-xs text-rose-200">
                <span>{analysisError}</span>
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/16 text-white font-medium shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Tentar novamente
                </button>
              </div>
            )}

            {!analysisLoading && analysis && trainingCopy && (
              <div className="mt-3.5 space-y-3.5">
                {/* Readiness & Next Focus Summary Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg bg-white/[0.04] border border-white/8 p-3">
                    <div className="text-[11px] text-slate-400">Prontidão para Exame Real</div>
                    <div
                      className={`font-display text-2xl font-bold tabular-nums mt-0.5 ${
                        readinessPct >= 65
                          ? 'text-emerald-400'
                          : readinessPct >= 40
                            ? 'text-amber-300'
                            : 'text-rose-400'
                      }`}
                    >
                      {readinessPct}%
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {analysis.examReadiness.yes
                        ? 'Perfil pronto para avaliação oficial'
                        : 'Recomenda-se treino prático adicional'}
                    </div>
                  </div>

                  <div className="sm:col-span-2 rounded-lg bg-sky-500/[0.08] border border-sky-400/25 p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                      <Compass className="w-3.5 h-3.5 shrink-0" />
                      <span>Prioridade de Treino: {trainingCopy.title}</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed mt-1">
                      {trainingCopy.advice}
                    </p>
                  </div>
                </div>

                {/* 4 Calibrated Rubric Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: 'Controlo de Velocidade', metric: analysis.speedDiscipline },
                    { label: 'Prioridade e Peões', metric: analysis.priorityPedestrians },
                    { label: 'Piscas e Disciplina de Via', metric: analysis.signalingLanes },
                    { label: 'Condução Defensiva', metric: analysis.defensiveSafety },
                  ].map(({ label, metric }) => {
                    const pct = Math.round(metric.normalized * 100);
                    const barColor =
                      pct >= 75 ? 'bg-emerald-400' : pct >= 48 ? 'bg-amber-400' : 'bg-rose-400';
                    return (
                      <div key={label} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200 font-medium">{label}</span>
                          <span className="text-[11px] text-slate-400 truncate">
                            {metric.topLabel}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <div>
            <h3 className="text-xs font-semibold text-slate-400 mb-3">
              Registo Detalhado do Percurso ({chronologicalEvents.length} ocorrências)
            </h3>

          {chronologicalEvents.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Nenhuma infração ou ocorrência especial registada durante a condução.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {chronologicalEvents.map((evt) => {
                const isGood = evt.severity === 'compliant';
                const deltaColor = isGood
                  ? 'text-emerald-400'
                  : evt.severity === 'very_grave'
                    ? 'text-red-400'
                    : evt.severity === 'grave'
                      ? 'text-rose-400'
                      : evt.severity === 'medium'
                        ? 'text-orange-400'
                        : 'text-amber-300';

                return (
                  <div key={evt.id} className="py-3.5 flex items-start gap-3.5">
                    <div className="shrink-0 mt-0.5">
                      {evt.signType ? (
                        <TrafficSignIcon type={evt.signType} size={34} stopText={country.stopText} />
                      ) : isGood ? (
                        <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                      ) : evt.severity === 'grave' || evt.severity === 'very_grave' ? (
                        <XCircle className="w-6 h-6 text-rose-400" />
                      ) : (
                        <AlertTriangle className="w-6 h-6 text-amber-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span className="font-mono-num text-slate-300">{evt.distanceM} m</span>
                        <span aria-hidden="true">·</span>
                        <span className={deltaColor}>{severityLabel(evt.severity)}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-100 mt-0.5">{evt.title}</div>
                      <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{evt.detail}</p>
                      {evt.sanctionNote && (
                        <p className="text-[11px] text-rose-300/90 mt-1">{evt.sanctionNote}</p>
                      )}
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1.5">
                      <div className={`font-mono-num text-sm font-semibold ${deltaColor}`}>
                        {evt.pointsDelta > 0 ? `+${evt.pointsDelta}` : evt.pointsDelta} pts
                      </div>
                      {canReplay && onOpenReplay && (
                        <button
                          type="button"
                          onClick={() => onOpenReplay(evt.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isGood
                              ? 'bg-white/6 hover:bg-white/12 text-slate-300 hover:text-white border border-white/10'
                              : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/35'
                          }`}
                        >
                          <Film className="w-3 h-3" />
                          {isGood ? 'Rever' : 'Ver Erro'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-white/10 bg-[#0d111a] flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onMenu}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white bg-white/6 hover:bg-white/12 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Map className="w-4 h-4" />
            Alterar País / Percurso
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            {canReplay && onOpenReplay && (
              <button
                type="button"
                onClick={() => onOpenReplay()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-sky-100 bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Film className="w-4 h-4 text-sky-300" />
                {errorCount > 0 ? `Ver Replay dos Erros (${errorCount})` : 'Ver Replay 3D'}
              </button>
            )}
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-950 bg-sky-500 hover:bg-sky-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Repetir Exame
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
