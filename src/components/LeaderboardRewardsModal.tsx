import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Loader2,
  Lock,
  Medal,
  RefreshCw,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import {
  fetchTop10Leaderboard,
  getDriverRankInfo,
  REWARD_BADGES,
  updateSavedDriverName,
  type DriverProfile,
  type LeaderboardEntry,
} from '../game/competition';

interface LeaderboardRewardsModalProps {
  profile: DriverProfile;
  initialTab?: 'leaderboard' | 'rewards';
  onProfileChange: (next: DriverProfile) => void;
  onClose: () => void;
}

const ROUTE_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'full_exam', label: 'Exame Completo' },
  { id: 'urban_practice', label: 'Treino Urbano' },
  { id: 'boulevard_multilane', label: 'Multi-Vias' },
  { id: 'highway_multilane', label: 'Via Rápida' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const LeaderboardRewardsModal: React.FC<LeaderboardRewardsModalProps> = ({
  profile,
  initialTab = 'leaderboard',
  onProfileChange,
  onClose,
}) => {
  const [tab, setTab] = useState<'leaderboard' | 'rewards'>(initialTab);
  const [routeFilter, setRouteFilter] = useState('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState(profile.driverName);
  const [nameSaved, setNameSaved] = useState(false);

  const loadBoard = (filterId: string) => {
    setLoading(true);
    setError(null);
    fetchTop10Leaderboard(filterId)
      .then((list) => {
        setEntries(list);
        setLoading(false);
      })
      .catch(() => {
        setError('Não foi possível carregar o Top 10 neste momento.');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadBoard(routeFilter);
  }, [routeFilter]);

  const rankInfo = getDriverRankInfo(profile.xp);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = updateSavedDriverName(nameInput);
    onProfileChange(updated);
    setNameInput(updated.driverName);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Top 10 Melhores Classificados e Recompensas"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#0d121d]">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>Quadro de Honra &amp; Progressão</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
              Top 10 Melhores e Recompensas
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar classificação e recompensas"
            className="p-2 rounded-lg bg-white/6 hover:bg-white/14 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 py-3 border-b border-white/10 bg-[#0d111a] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#080c14] border border-white/10">
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'leaderboard'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              Top 10 Melhores
            </button>
            <button
              type="button"
              onClick={() => setTab('rewards')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'rewards'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              Recompensas &amp; Medalhas ({profile.unlockedBadges.length}/{REWARD_BADGES.length})
            </button>
          </div>

          <div className="text-xs text-slate-300 font-mono-num">
            {rankInfo.current.title} · <strong className="text-amber-300">{profile.xp} XP</strong> ·{' '}
            <strong className="text-sky-300">{profile.stars} ★</strong>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'leaderboard' ? (
            <div className="space-y-4">
              {/* Route Filters + Refresh */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0a0e17] border border-white/10">
                  {ROUTE_FILTERS.map((rf) => (
                    <button
                      key={rf.id}
                      type="button"
                      onClick={() => setRouteFilter(rf.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        routeFilter === rf.id
                          ? 'bg-slate-100 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {rf.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => loadBoard(routeFilter)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Atualizar
                </button>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  A carregar os 10 melhores condutores...
                </div>
              ) : error ? (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                  {error}
                </div>
              ) : entries.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Ainda não existem classificações registadas neste percurso. Conclua uma condução e registe a sua nota!
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 overflow-hidden bg-[#0d111a]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 bg-[#0a0e17] text-[11px] font-semibold text-slate-400">
                          <th className="py-2.5 px-3.5 w-12">#</th>
                          <th className="py-2.5 px-3.5">Condutor</th>
                          <th className="py-2.5 px-3.5">Percurso</th>
                          <th className="py-2.5 px-3.5 text-right">Nota</th>
                          <th className="py-2.5 px-3.5 text-right">Erros</th>
                          <th className="py-2.5 px-3.5 text-right">Sinais</th>
                          <th className="py-2.5 px-3.5 text-right">Tempo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/8 text-xs">
                        {entries.map((entry, idx) => {
                          const pos = idx + 1;
                          const posColor =
                            pos === 1
                              ? 'text-yellow-300 font-bold'
                              : pos === 2
                                ? 'text-slate-200 font-bold'
                                : pos === 3
                                  ? 'text-amber-500 font-bold'
                                  : 'text-slate-400';
                          return (
                            <tr key={entry.id} className="hover:bg-white/[0.02]">
                              <td className={`py-3 px-3.5 font-mono-num ${posColor}`}>
                                #{pos}
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-white">
                                  {entry.driverName}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {entry.rankTitle} · {entry.countryCode}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 text-slate-300 max-w-[220px] truncate">
                                {entry.routeName}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num font-bold text-emerald-400">
                                {entry.score} pts
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num text-slate-200">
                                {entry.totalErrors}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num text-sky-300">
                                {entry.compliantCount}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num text-slate-400">
                                {formatDuration(entry.elapsedSec)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Driver Name & Rank Progression Card */}
              <div className="rounded-xl bg-[#0d121d] border border-white/10 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      Nível {rankInfo.current.level} · Patente Oficial
                    </div>
                    <div className={`font-display text-2xl font-bold mt-0.5 ${rankInfo.current.accentClass}`}>
                      {rankInfo.current.title}
                    </div>
                  </div>

                  <form onSubmit={handleSaveName} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="O seu nome"
                      aria-label="Nome do condutor"
                      className="px-3 py-1.5 rounded-lg bg-[#080c14] border border-white/12 text-xs text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {nameSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Guardado
                        </>
                      ) : (
                        'Guardar Nome'
                      )}
                    </button>
                  </form>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                    <span className="font-mono-num text-white font-semibold">
                      {profile.xp} XP
                    </span>
                    <span>
                      {rankInfo.next
                        ? `Próxima patente: ${rankInfo.next.title} (${rankInfo.next.minXp} XP)`
                        : 'Patente Máxima Alcançada'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-300"
                      style={{ width: `${Math.max(4, rankInfo.progressPct)}%` }}
                    />
                  </div>
                </div>

                {/* 4 Clean Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10 pt-2 border-t border-white/10">
                  <div className="py-2 sm:px-3 first:sm:pl-0">
                    <div className="text-[11px] text-slate-400">Estrelas</div>
                    <div className="font-display text-xl font-bold tabular-nums text-amber-300 flex items-center gap-1 mt-0.5">
                      <Star className="w-4 h-4 fill-amber-300" />
                      {profile.stars}
                    </div>
                  </div>
                  <div className="py-2 sm:px-3">
                    <div className="text-[11px] text-slate-400">Melhor Nota</div>
                    <div className="font-display text-xl font-bold tabular-nums text-emerald-400 mt-0.5">
                      {profile.bestScore} pts
                    </div>
                  </div>
                  <div className="py-2 sm:px-3">
                    <div className="text-[11px] text-slate-400">Vitórias em Duelos</div>
                    <div className="font-display text-xl font-bold tabular-nums text-sky-300 mt-0.5">
                      {profile.duelsWon}
                      <span className="text-xs font-normal text-slate-400 ml-1">
                        / {profile.duelsPlayed}
                      </span>
                    </div>
                  </div>
                  <div className="py-2 sm:px-3">
                    <div className="text-[11px] text-slate-400">Percursos Concluídos</div>
                    <div className="font-display text-xl font-bold tabular-nums text-white mt-0.5">
                      {profile.runsCompleted}
                    </div>
                  </div>
                </div>
              </div>

              {/* 10 Unlockable Medals Grid */}
              <div>
                <h3 className="text-xs font-semibold text-slate-300 mb-3">
                  Medalhas e Troféus Desbloqueáveis
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {REWARD_BADGES.map((badge) => {
                    const unlocked = profile.unlockedBadges.includes(badge.id);
                    const tierColor =
                      badge.tier === 'gold'
                        ? 'text-yellow-300'
                        : badge.tier === 'silver'
                          ? 'text-sky-300'
                          : 'text-amber-400';
                    return (
                      <div
                        key={badge.id}
                        className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                          unlocked
                            ? 'bg-[#0f172a] border-amber-400/35'
                            : 'bg-[#0b0f18] border-white/8 opacity-70'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            unlocked ? 'bg-amber-500/15' : 'bg-white/5'
                          }`}
                        >
                          {unlocked ? (
                            <Medal className={`w-5 h-5 ${tierColor}`} />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-500" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-bold ${
                                unlocked ? 'text-white' : 'text-slate-400'
                              }`}
                            >
                              {badge.title}
                            </span>
                            <span className="font-mono-num text-[11px] font-semibold text-amber-300 shrink-0">
                              +{badge.xpBonus} XP
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                            {badge.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
