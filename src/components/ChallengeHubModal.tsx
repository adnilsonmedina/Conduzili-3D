import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  fetchStudentChallenges,
  lookupStudentChallenge,
  type StudentChallenge,
} from '../game/competition';
import type { CountryCodeConfig, RouteDefinition, RouteId } from '../game/types';

interface ChallengeHubModalProps {
  country: CountryCodeConfig;
  routeChoices: RouteDefinition[];
  defaultDriverName: string;
  defaultRouteId: RouteId;
  hasCustomTeacherRoute: boolean;
  customTeacherRouteName?: string;
  onStartLocalDuel: (params: {
    player1Name: string;
    player2Name: string;
    routeId: RouteId;
  }) => void;
  onAcceptStudentChallenge: (challenge: StudentChallenge, challengerResponderName: string) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const ChallengeHubModal: React.FC<ChallengeHubModalProps> = ({
  country,
  routeChoices,
  defaultDriverName,
  defaultRouteId,
  hasCustomTeacherRoute,
  customTeacherRouteName,
  onStartLocalDuel,
  onAcceptStudentChallenge,
  onClose,
}) => {
  const [tab, setTab] = useState<'local' | 'students'>('local');
  const [player1Name, setPlayer1Name] = useState(
    defaultDriverName && defaultDriverName !== 'Condutor' ? defaultDriverName : 'Aluno 1',
  );
  const [player2Name, setPlayer2Name] = useState('Aluno 2');
  const [selectedRouteId, setSelectedRouteId] = useState<RouteId>(
    defaultRouteId === 'teacher_custom' && !hasCustomTeacherRoute ? 'urban_practice' : defaultRouteId,
  );

  // Student-to-Student Online Challenge Board state
  const [myStudentName, setMyStudentName] = useState(
    defaultDriverName && defaultDriverName !== 'Condutor' ? defaultDriverName : '',
  );
  const [codeInput, setCodeInput] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [challenges, setChallenges] = useState<StudentChallenge[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const loadChallenges = () => {
    setLoadingList(true);
    setListError(null);
    fetchStudentChallenges()
      .then((items) => {
        setChallenges(items);
        setLoadingList(false);
      })
      .catch(() => {
        setListError('Não foi possível carregar os desafios abertos.');
        setLoadingList(false);
      });
  };

  useEffect(() => {
    if (tab === 'students') {
      loadChallenges();
    }
  }, [tab]);

  const handleLocalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p1 = player1Name.trim() || 'Aluno 1';
    const p2 = player2Name.trim() || 'Aluno 2';
    onStartLocalDuel({
      player1Name: p1,
      player2Name: p2,
      routeId: selectedRouteId,
    });
  };

  const handleAcceptByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = codeInput.trim().toUpperCase();
    if (!trimmedCode) {
      setLookupError('Introduza o código do desafio (ex.: VR-8K4M).');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const found = await lookupStudentChallenge(trimmedCode);
      const responder = myStudentName.trim() || defaultDriverName || 'Aluno Desafiado';
      onAcceptStudentChallenge(found, responder);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Código de desafio não encontrado.');
      setLookupLoading(false);
    }
  };

  const handleAcceptFromBoard = (challenge: StudentChallenge) => {
    const responder = myStudentName.trim() || defaultDriverName || 'Aluno Desafiado';
    onAcceptStudentChallenge(challenge, responder);
  };

  const openChallenges = challenges.filter((c) => c.status === 'open');
  const completedChallenges = challenges.filter((c) => c.status === 'completed');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 10, 16, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Modo Desafio 1v1 entre Condutores"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#111622] border border-white/12 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#0d121d]">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Swords className="w-4 h-4 shrink-0" />
              <span>Competição Rodoviária · {country.name}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
              Desafio 1v1 de Regras e Sinais
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar desafios"
            className="p-2 rounded-lg bg-white/6 hover:bg-white/14 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Mode Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-white/10 bg-[#0d111a]">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#080c14] border border-white/10">
            <button
              type="button"
              onClick={() => setTab('local')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'local'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Duelo Local 1v1 (2 Condutores)
            </button>
            <button
              type="button"
              onClick={() => setTab('students')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'students'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              Desafiar Outro Aluno (Código / Mural)
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'local' ? (
            <form onSubmit={handleLocalSubmit} className="space-y-5">
              <p className="text-xs text-slate-300 leading-relaxed">
                Dois condutores percorrem a mesma estrada com as mesmas regras de trânsito. No final comparamos quem obteve maior pontuação, quem cometeu menos erros e quem cumpriu mais sinais.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="duel-p1"
                    className="block text-xs font-medium text-sky-300 mb-1.5"
                  >
                    Condutor 1 (1.º Turno)
                  </label>
                  <input
                    id="duel-p1"
                    type="text"
                    maxLength={32}
                    value={player1Name}
                    onChange={(e) => setPlayer1Name(e.target.value)}
                    placeholder="Nome do Condutor 1"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d16] border border-white/12 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="duel-p2"
                    className="block text-xs font-medium text-amber-300 mb-1.5"
                  >
                    Condutor 2 (2.º Turno)
                  </label>
                  <input
                    id="duel-p2"
                    type="text"
                    maxLength={32}
                    value={player2Name}
                    onChange={(e) => setPlayer2Name(e.target.value)}
                    placeholder="Nome do Condutor 2"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#090d16] border border-white/12 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400 mb-2">
                  Percurso do Duelo ({country.name})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {routeChoices.map((route) => {
                    const active = selectedRouteId === route.id;
                    return (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => setSelectedRouteId(route.id)}
                        className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/14 border-sky-400/70 text-white'
                            : 'bg-[#0d111a] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold">{route.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {route.subtitle}
                        </div>
                      </button>
                    );
                  })}
                  {hasCustomTeacherRoute && customTeacherRouteName && (
                    <button
                      type="button"
                      onClick={() => setSelectedRouteId('teacher_custom')}
                      className={`text-left p-3 rounded-xl border transition-colors cursor-pointer sm:col-span-2 ${
                        selectedRouteId === 'teacher_custom'
                          ? 'bg-emerald-500/14 border-emerald-400/70 text-white'
                          : 'bg-[#0d111a] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        Aula do Professor · {customTeacherRouteName}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Usar o percurso personalizado criado no Estúdio do Professor
                      </div>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0d121d] border border-white/10 text-xs text-slate-300 space-y-1">
                <div className="font-semibold text-white">Critérios Oficiais de Desempate</div>
                <div className="text-slate-400">
                  1. Aprovação no Código · 2. Maior Pontuação · 3. Menos Infrações Graves · 4. Menos Erros Totais · 5. Mais Sinais Cumpridos · 6. Menor Tempo
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Swords className="w-4 h-4" />
                  Iniciar Turno de {player1Name.trim() || 'Aluno 1'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Responder Name + Join by Code */}
              <div className="p-4 rounded-xl bg-[#0d121d] border border-white/10 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="student-my-name"
                      className="block text-xs font-medium text-slate-400 mb-1"
                    >
                      O Seu Nome de Aluno
                    </label>
                    <input
                      id="student-my-name"
                      type="text"
                      maxLength={32}
                      value={myStudentName}
                      onChange={(e) => setMyStudentName(e.target.value)}
                      placeholder="Ex.: Diogo Silva"
                      className="w-full px-3 py-2 rounded-lg bg-[#090d16] border border-white/12 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <form onSubmit={handleAcceptByCode}>
                    <label
                      htmlFor="student-code-input"
                      className="block text-xs font-medium text-slate-400 mb-1"
                    >
                      Código de Desafio Recebido
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="student-code-input"
                        type="text"
                        maxLength={12}
                        value={codeInput}
                        onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                        placeholder="VR-8K4M"
                        className="flex-1 px-3 py-2 rounded-lg bg-[#090d16] border border-white/12 text-sm font-mono-num uppercase text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        disabled={lookupLoading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {lookupLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5" />
                        )}
                        Aceitar
                      </button>
                    </div>
                  </form>
                </div>

                {lookupError && (
                  <div className="text-xs text-rose-300">{lookupError}</div>
                )}

                <div className="text-[11px] text-slate-400">
                  Dica: conclua qualquer percurso e clique em <strong className="text-slate-200">Desafiar Outro Aluno</strong> no relatório final para gerar o seu próprio código e lançar um desafio no mural.
                </div>
              </div>

              {/* Open Student Challenges Board */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Desafios Abertos de Alunos ({openChallenges.length})
                  </h3>
                  <button
                    type="button"
                    onClick={loadChallenges}
                    className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                    Atualizar
                  </button>
                </div>

                {loadingList && challenges.length === 0 ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                    A carregar mural de desafios...
                  </div>
                ) : listError ? (
                  <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200">
                    {listError}
                  </div>
                ) : openChallenges.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-white/12 text-center text-xs text-slate-400">
                    Ainda não existem desafios abertos. Conclua um exame e lance o primeiro desafio!
                  </div>
                ) : (
                  <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#0d111a] overflow-hidden">
                    {openChallenges.map((ch) => (
                      <div
                        key={ch.code}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-mono-num font-bold text-amber-300">
                              {ch.code}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="font-semibold text-white">{ch.challengerName}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400">{ch.countryName}</span>
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5 truncate">
                            {ch.routeName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                            Meta a bater: {ch.challengerResult.score} pts ·{' '}
                            {ch.challengerResult.totalErrors} erros ·{' '}
                            {ch.challengerResult.compliantCount} sinais cumpridos ·{' '}
                            {formatDuration(ch.challengerResult.elapsedSec)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAcceptFromBoard(ch)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          Aceitar Desafio
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Completed Duels */}
              {completedChallenges.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-400">
                    Duelos Recentes Concluídos ({completedChallenges.length})
                  </h3>
                  <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#0d111a] overflow-hidden">
                    {completedChallenges.slice(0, 5).map((ch) => (
                      <div
                        key={ch.code}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono-num text-slate-400 mr-2">{ch.code}</span>
                          <span className="text-white font-medium">{ch.challengerName}</span>
                          <span className="text-slate-400 mx-1.5">
                            ({ch.challengerResult.score} pts) vs
                          </span>
                          <span className="text-white font-medium">{ch.opponentName}</span>
                          <span className="text-slate-400 ml-1.5">
                            ({ch.opponentResult?.score ?? 0} pts)
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1 text-emerald-300 font-semibold whitespace-nowrap">
                          {ch.winner === 'tie' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Empate
                            </>
                          ) : (
                            <>
                              <Trophy className="w-3.5 h-3.5 text-amber-300" />
                              Vencedor:{' '}
                              {ch.winner === 'challenger' ? ch.challengerName : ch.opponentName}
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
