import type { CountryCodeConfig, HudSnapshot, RouteId } from './types';

export interface DuelRunSummary {
  driverName: string;
  score: number;
  passed: boolean;
  totalErrors: number;
  minorErrors: number;
  mediumErrors: number;
  graveErrors: number;
  veryGraveErrors: number;
  compliantCount: number;
  distanceM: number;
  elapsedSec: number;
}

export interface LeaderboardEntry {
  id: string;
  driverName: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  routeId: string;
  routeName: string;
  score: number;
  totalErrors: number;
  graveErrors: number;
  compliantCount: number;
  elapsedSec: number;
  passed: boolean;
  rankTitle: string;
  createdAt: string;
}

export interface StudentChallenge {
  code: string;
  challengerName: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  routeId: string;
  routeName: string;
  challengerResult: DuelRunSummary;
  opponentName?: string;
  opponentResult?: DuelRunSummary;
  winner?: 'challenger' | 'opponent' | 'tie';
  winnerReason?: string;
  status: 'open' | 'completed';
  createdAt: string;
  completedAt?: string;
}

export interface ActiveDuelSession {
  mode: 'local_1v1' | 'accept_student_challenge';
  routeId: RouteId;
  routeName: string;
  countryId: string;
  player1Name: string;
  player2Name: string;
  currentTurn: 1 | 2;
  player1Result: DuelRunSummary | null;
  player2Result: DuelRunSummary | null;
  challengeCode?: string;
}

export interface DriverRankTier {
  level: number;
  title: string;
  minXp: number;
  accentClass: string;
}

export const DRIVER_RANKS: DriverRankTier[] = [
  { level: 1, title: 'Recruta do Volante', minXp: 0, accentClass: 'text-slate-200' },
  { level: 2, title: 'Condutor Urbano', minXp: 250, accentClass: 'text-sky-300' },
  { level: 3, title: 'Especialista de Sinais', minXp: 650, accentClass: 'text-emerald-300' },
  { level: 4, title: 'Mestre da Estrada', minXp: 1250, accentClass: 'text-amber-300' },
  { level: 5, title: 'Instrutor de Honra', minXp: 2100, accentClass: 'text-orange-300' },
  { level: 6, title: 'Lenda ViaReal', minXp: 3200, accentClass: 'text-yellow-300' },
];

export type RewardBadgeId =
  | 'first_drive'
  | 'official_pass'
  | 'flawless_driver'
  | 'signal_master'
  | 'roundabout_pro'
  | 'duel_winner'
  | 'duel_champion'
  | 'top10_elite'
  | 'teacher_studio'
  | 'safe_marathon';

export interface RewardBadgeDefinition {
  id: RewardBadgeId;
  title: string;
  description: string;
  xpBonus: number;
  tier: 'bronze' | 'silver' | 'gold';
}

export const REWARD_BADGES: RewardBadgeDefinition[] = [
  {
    id: 'first_drive',
    title: 'Primeira Viagem',
    description: 'Completar o primeiro percurso avaliado até ao fim.',
    xpBonus: 80,
    tier: 'bronze',
  },
  {
    id: 'official_pass',
    title: 'Aprovação Oficial',
    description: 'Obter aprovação com nota igual ou superior à mínima do país.',
    xpBonus: 120,
    tier: 'bronze',
  },
  {
    id: 'flawless_driver',
    title: 'Condução Impecável',
    description: 'Terminar um percurso com 0 erros e pontuação de pelo menos 95 pts.',
    xpBonus: 250,
    tier: 'gold',
  },
  {
    id: 'signal_master',
    title: 'Mestre dos Sinais',
    description: 'Acumular 15 cumprimentos corretos de regras e sinais de trânsito.',
    xpBonus: 150,
    tier: 'silver',
  },
  {
    id: 'roundabout_pro',
    title: 'Rei das Rotundas',
    description: 'Concluir com aprovação um percurso com rotundas sem infrações graves.',
    xpBonus: 160,
    tier: 'silver',
  },
  {
    id: 'duel_winner',
    title: 'Vencedor de Duelo',
    description: 'Vencer o primeiro desafio 1v1 contra outro condutor.',
    xpBonus: 180,
    tier: 'silver',
  },
  {
    id: 'duel_champion',
    title: 'Campeão dos Desafios',
    description: 'Conquistar 3 vitórias em desafios entre condutores.',
    xpBonus: 300,
    tier: 'gold',
  },
  {
    id: 'top10_elite',
    title: 'Top 10 da Estrada',
    description: 'Entrar na classificação oficial dos 10 melhores condutores.',
    xpBonus: 220,
    tier: 'gold',
  },
  {
    id: 'teacher_studio',
    title: 'Aula Prática Personalizada',
    description: 'Criar e conduzir uma aula no Estúdio do Professor.',
    xpBonus: 110,
    tier: 'bronze',
  },
  {
    id: 'safe_marathon',
    title: 'Maratonista Seguro',
    description: 'Percorrer mais de 5 km acumulados no simulador.',
    xpBonus: 180,
    tier: 'silver',
  },
];

export interface DriverProfile {
  driverName: string;
  xp: number;
  stars: number;
  runsCompleted: number;
  perfectRuns: number;
  duelsPlayed: number;
  duelsWon: number;
  totalCompliant: number;
  totalDistanceM: number;
  cleanStreak: number;
  bestScore: number;
  unlockedBadges: RewardBadgeId[];
}

export interface RunRewardOutcome {
  profile: DriverProfile;
  xpGained: number;
  starsEarned: number;
  newlyUnlockedBadges: RewardBadgeDefinition[];
  leveledUp: boolean;
  rank: DriverRankTier;
}

const PROFILE_STORAGE_KEY = 'viareal_driver_profile_v1';

const DEFAULT_PROFILE: DriverProfile = {
  driverName: 'Condutor',
  xp: 0,
  stars: 0,
  runsCompleted: 0,
  perfectRuns: 0,
  duelsPlayed: 0,
  duelsWon: 0,
  totalCompliant: 0,
  totalDistanceM: 0,
  cleanStreak: 0,
  bestScore: 0,
  unlockedBadges: [],
};

export function loadDriverProfile(): DriverProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<DriverProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveDriverProfile(profile: DriverProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function updateSavedDriverName(name: string): DriverProfile {
  const clean = name.trim().slice(0, 32) || 'Condutor';
  const next = { ...loadDriverProfile(), driverName: clean };
  saveDriverProfile(next);
  return next;
}

export function getDriverRankInfo(xp: number): {
  current: DriverRankTier;
  next: DriverRankTier | null;
  progressPct: number;
} {
  let current = DRIVER_RANKS[0];
  let next: DriverRankTier | null = DRIVER_RANKS[1] ?? null;
  for (let i = 0; i < DRIVER_RANKS.length; i++) {
    if (xp >= DRIVER_RANKS[i].minXp) {
      current = DRIVER_RANKS[i];
      next = DRIVER_RANKS[i + 1] ?? null;
    }
  }
  const progressPct = next
    ? Math.min(
        100,
        Math.max(0, Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100)),
      )
    : 100;
  return { current, next, progressPct };
}

export function buildDuelRunSummary(driverName: string, hud: HudSnapshot): DuelRunSummary {
  const totalErrors =
    hud.counts.minor + hud.counts.medium + hud.counts.grave + hud.counts.veryGrave;
  return {
    driverName: driverName.trim().slice(0, 32) || 'Condutor',
    score: Math.round(hud.score),
    passed: hud.passed,
    totalErrors,
    minorErrors: hud.counts.minor,
    mediumErrors: hud.counts.medium,
    graveErrors: hud.counts.grave,
    veryGraveErrors: hud.counts.veryGrave,
    compliantCount: hud.counts.compliant,
    distanceM: Math.round(hud.distanceM),
    elapsedSec: Math.max(1, Math.round(hud.elapsedSec)),
  };
}

export function evaluateLocalDuelWinner(
  p1: DuelRunSummary,
  p2: DuelRunSummary,
): { winner: 'p1' | 'p2' | 'tie'; reason: string } {
  if (p1.passed !== p2.passed) {
    return p1.passed
      ? { winner: 'p1', reason: `${p1.driverName} foi aprovado respeitando o Código de Estrada.` }
      : { winner: 'p2', reason: `${p2.driverName} foi aprovado respeitando o Código de Estrada.` };
  }
  if (p1.score !== p2.score) {
    return p1.score > p2.score
      ? { winner: 'p1', reason: `Pontuação superior (${p1.score} vs ${p2.score} pts).` }
      : { winner: 'p2', reason: `Pontuação superior (${p2.score} vs ${p1.score} pts).` };
  }
  const p1Severe = p1.graveErrors + p1.veryGraveErrors;
  const p2Severe = p2.graveErrors + p2.veryGraveErrors;
  if (p1Severe !== p2Severe) {
    return p1Severe < p2Severe
      ? { winner: 'p1', reason: `Menos contraordenações graves (${p1Severe} vs ${p2Severe}).` }
      : { winner: 'p2', reason: `Menos contraordenações graves (${p2Severe} vs ${p1Severe}).` };
  }
  if (p1.totalErrors !== p2.totalErrors) {
    return p1.totalErrors < p2.totalErrors
      ? { winner: 'p1', reason: `Menos erros cometidos (${p1.totalErrors} vs ${p2.totalErrors}).` }
      : { winner: 'p2', reason: `Menos erros cometidos (${p2.totalErrors} vs ${p1.totalErrors}).` };
  }
  if (p1.compliantCount !== p2.compliantCount) {
    return p1.compliantCount > p2.compliantCount
      ? {
          winner: 'p1',
          reason: `Mais sinais e regras cumpridos (${p1.compliantCount} vs ${p2.compliantCount}).`,
        }
      : {
          winner: 'p2',
          reason: `Mais sinais e regras cumpridos (${p2.compliantCount} vs ${p1.compliantCount}).`,
        };
  }
  if (Math.abs(p1.elapsedSec - p2.elapsedSec) >= 1) {
    return p1.elapsedSec < p2.elapsedSec
      ? { winner: 'p1', reason: 'Empate em nota e regras, decidido pelo menor tempo.' }
      : { winner: 'p2', reason: 'Empate em nota e regras, decidido pelo menor tempo.' };
  }
  return { winner: 'tie', reason: 'Empate técnico absoluto em pontuação, regras e tempo!' };
}

export function awardRunRewards(params: {
  hud: HudSnapshot;
  routeHasRoundabout: boolean;
  isTeacherLesson: boolean;
  duelWon?: boolean;
  duelPlayed?: boolean;
  enteredTop10?: boolean;
}): RunRewardOutcome {
  const prev = loadDriverProfile();
  const prevRank = getDriverRankInfo(prev.xp).current;

  const totalErrors =
    params.hud.counts.minor +
    params.hud.counts.medium +
    params.hud.counts.grave +
    params.hud.counts.veryGrave;
  const graveCount = params.hud.counts.grave + params.hud.counts.veryGrave;

  // Compute stars (0..3) and base XP
  let starsEarned = 0;
  if (params.hud.passed) {
    starsEarned = 1;
    if (params.hud.score >= 85 && graveCount === 0) starsEarned = 2;
    if (params.hud.score >= 95 && totalErrors === 0) starsEarned = 3;
  }

  let xpGained =
    40 +
    Math.round(params.hud.score * 0.9) +
    params.hud.counts.compliant * 12 +
    (params.hud.passed ? 50 : 0) +
    (params.duelWon ? 90 : 0);

  const next: DriverProfile = {
    ...prev,
    runsCompleted: prev.runsCompleted + 1,
    perfectRuns: prev.perfectRuns + (params.hud.score >= 95 && totalErrors === 0 ? 1 : 0),
    duelsPlayed: prev.duelsPlayed + (params.duelPlayed ? 1 : 0),
    duelsWon: prev.duelsWon + (params.duelWon ? 1 : 0),
    totalCompliant: prev.totalCompliant + params.hud.counts.compliant,
    totalDistanceM: prev.totalDistanceM + Math.round(params.hud.distanceM),
    cleanStreak: params.hud.passed && graveCount === 0 ? prev.cleanStreak + 1 : 0,
    bestScore: Math.max(prev.bestScore, Math.round(params.hud.score)),
    stars: prev.stars + starsEarned,
    unlockedBadges: [...prev.unlockedBadges],
  };

  const newlyUnlockedBadges: RewardBadgeDefinition[] = [];
  const tryUnlock = (id: RewardBadgeId, condition: boolean) => {
    if (!condition || next.unlockedBadges.includes(id)) return;
    const def = REWARD_BADGES.find((b) => b.id === id);
    if (!def) return;
    next.unlockedBadges.push(id);
    newlyUnlockedBadges.push(def);
    xpGained += def.xpBonus;
  };

  tryUnlock('first_drive', next.runsCompleted >= 1);
  tryUnlock('official_pass', params.hud.passed);
  tryUnlock('flawless_driver', params.hud.score >= 95 && totalErrors === 0);
  tryUnlock('signal_master', next.totalCompliant >= 15);
  tryUnlock(
    'roundabout_pro',
    params.routeHasRoundabout && params.hud.passed && graveCount === 0,
  );
  tryUnlock('duel_winner', next.duelsWon >= 1);
  tryUnlock('duel_champion', next.duelsWon >= 3);
  tryUnlock('top10_elite', Boolean(params.enteredTop10));
  tryUnlock('teacher_studio', params.isTeacherLesson);
  tryUnlock('safe_marathon', next.totalDistanceM >= 5000);

  next.xp = prev.xp + xpGained;
  saveDriverProfile(next);

  const nextRank = getDriverRankInfo(next.xp).current;
  return {
    profile: next,
    xpGained,
    starsEarned,
    newlyUnlockedBadges,
    leveledUp: nextRank.level > prevRank.level,
    rank: nextRank,
  };
}

export function unlockTop10BadgeIfNeeded(): DriverProfile {
  const profile = loadDriverProfile();
  if (profile.unlockedBadges.includes('top10_elite')) return profile;
  const def = REWARD_BADGES.find((b) => b.id === 'top10_elite');
  const next: DriverProfile = {
    ...profile,
    xp: profile.xp + (def?.xpBonus ?? 220),
    unlockedBadges: [...profile.unlockedBadges, 'top10_elite'],
  };
  saveDriverProfile(next);
  return next;
}

// ==================== API CLIENT HELPERS ====================

export async function fetchTop10Leaderboard(routeId = 'all'): Promise<LeaderboardEntry[]> {
  const qs = routeId && routeId !== 'all' ? `?routeId=${encodeURIComponent(routeId)}` : '';
  const res = await fetch(`/api/competition/leaderboard${qs}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Falha ao carregar classificação Top 10.');
  const data = (await res.json()) as { entries: LeaderboardEntry[] };
  return data.entries ?? [];
}

export async function submitLeaderboardScore(params: {
  driverName: string;
  country: CountryCodeConfig;
  routeId: string;
  routeName: string;
  hud: HudSnapshot;
  rankTitle: string;
}): Promise<{ entries: LeaderboardEntry[]; rankPosition: number | null }> {
  const totalErrors =
    params.hud.counts.minor +
    params.hud.counts.medium +
    params.hud.counts.grave +
    params.hud.counts.veryGrave;
  const graveErrors = params.hud.counts.grave + params.hud.counts.veryGrave;

  const res = await fetch('/api/competition/leaderboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      driverName: params.driverName.trim().slice(0, 32) || 'Condutor',
      countryId: params.country.id,
      countryCode: params.country.code,
      countryName: params.country.name,
      routeId: params.routeId,
      routeName: params.routeName,
      score: Math.round(params.hud.score),
      totalErrors,
      graveErrors,
      compliantCount: params.hud.counts.compliant,
      elapsedSec: Math.max(1, Math.round(params.hud.elapsedSec)),
      passed: params.hud.passed,
      rankTitle: params.rankTitle,
    }),
  });
  if (!res.ok) throw new Error('Não foi possível registar a pontuação no Top 10.');
  return (await res.json()) as { entries: LeaderboardEntry[]; rankPosition: number | null };
}

export async function fetchStudentChallenges(): Promise<StudentChallenge[]> {
  const res = await fetch('/api/competition/challenges', { cache: 'no-store' });
  if (!res.ok) throw new Error('Falha ao carregar desafios de alunos.');
  const data = (await res.json()) as { challenges: StudentChallenge[] };
  return data.challenges ?? [];
}

export async function lookupStudentChallenge(code: string): Promise<StudentChallenge> {
  const res = await fetch(`/api/competition/challenges/${encodeURIComponent(code.trim().toUpperCase())}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? 'Código de desafio não encontrado.');
  }
  const data = (await res.json()) as { challenge: StudentChallenge };
  return data.challenge;
}

export async function publishStudentChallenge(params: {
  challengerName: string;
  country: CountryCodeConfig;
  routeId: string;
  routeName: string;
  hud: HudSnapshot;
}): Promise<StudentChallenge> {
  const summary = buildDuelRunSummary(params.challengerName, params.hud);
  const res = await fetch('/api/competition/challenges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      challengerName: summary.driverName,
      countryId: params.country.id,
      countryCode: params.country.code,
      countryName: params.country.name,
      routeId: params.routeId,
      routeName: params.routeName,
      challengerResult: summary,
    }),
  });
  if (!res.ok) throw new Error('Não foi possível criar o código de desafio.');
  const data = (await res.json()) as { challenge: StudentChallenge };
  return data.challenge;
}

export async function submitChallengeAttempt(
  code: string,
  opponentResult: DuelRunSummary,
): Promise<StudentChallenge> {
  const res = await fetch(
    `/api/competition/challenges/${encodeURIComponent(code.trim().toUpperCase())}/complete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opponentResult }),
    },
  );
  if (!res.ok) throw new Error('Não foi possível registar o resultado do desafio.');
  const data = (await res.json()) as { challenge: StudentChallenge };
  return data.challenge;
}
