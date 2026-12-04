import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

interface CompetitionStoreData {
  leaderboard: LeaderboardEntry[];
  challenges: StudentChallenge[];
}

const STORE_FILE = path.join(os.tmpdir(), 'viareal_competition_v1.json');

function createSeedData(): CompetitionStoreData {
  const now = Date.now();
  return {
    leaderboard: [
      {
        id: 'seed-lb-1',
        driverName: 'Beatriz Monteiro',
        countryId: 'cv',
        countryCode: 'CV',
        countryName: 'Cabo Verde',
        routeId: 'full_exam',
        routeName: 'Exame Prático Completo (1+1 Vias) · Cabo Verde',
        score: 98,
        totalErrors: 0,
        graveErrors: 0,
        compliantCount: 14,
        elapsedSec: 184,
        passed: true,
        rankTitle: 'Mestre da Estrada',
        createdAt: new Date(now - 86400000 * 3).toISOString(),
      },
      {
        id: 'seed-lb-2',
        driverName: 'Tiago Fernandes',
        countryId: 'pt',
        countryCode: 'PT',
        countryName: 'Portugal',
        routeId: 'full_exam',
        routeName: 'Exame Prático Completo (1+1 Vias) · Portugal',
        score: 96,
        totalErrors: 1,
        graveErrors: 0,
        compliantCount: 13,
        elapsedSec: 192,
        passed: true,
        rankTitle: 'Especialista de Sinais',
        createdAt: new Date(now - 86400000 * 2).toISOString(),
      },
      {
        id: 'seed-lb-3',
        driverName: 'Kátia Lopes',
        countryId: 'cv',
        countryCode: 'CV',
        countryName: 'Cabo Verde',
        routeId: 'urban_practice',
        routeName: 'Treino Urbano (1+1 Vias) · Cabo Verde',
        score: 94,
        totalErrors: 1,
        graveErrors: 0,
        compliantCount: 10,
        elapsedSec: 118,
        passed: true,
        rankTitle: 'Especialista de Sinais',
        createdAt: new Date(now - 86400000 * 2).toISOString(),
      },
      {
        id: 'seed-lb-4',
        driverName: 'Rafael Tavares',
        countryId: 'br',
        countryCode: 'BR',
        countryName: 'Brasil',
        routeId: 'boulevard_multilane',
        routeName: 'Avenida Multi-Vias (2+2 Vias) · Brasil',
        score: 92,
        totalErrors: 2,
        graveErrors: 0,
        compliantCount: 11,
        elapsedSec: 146,
        passed: true,
        rankTitle: 'Condutor Urbano',
        createdAt: new Date(now - 86400000).toISOString(),
      },
      {
        id: 'seed-lb-5',
        driverName: 'Inês Delgado',
        countryId: 'ao',
        countryCode: 'AO',
        countryName: 'Angola',
        routeId: 'highway_multilane',
        routeName: 'Via Rápida / Autoestrada (2+2 Vias) · Angola',
        score: 90,
        totalErrors: 2,
        graveErrors: 0,
        compliantCount: 9,
        elapsedSec: 132,
        passed: true,
        rankTitle: 'Condutor Urbano',
        createdAt: new Date(now - 43200000).toISOString(),
      },
    ],
    challenges: [
      {
        code: 'VR-8K4M',
        challengerName: 'Beatriz Monteiro',
        countryId: 'cv',
        countryCode: 'CV',
        countryName: 'Cabo Verde',
        routeId: 'urban_practice',
        routeName: 'Treino Urbano (1+1 Vias) · Cabo Verde',
        challengerResult: {
          driverName: 'Beatriz Monteiro',
          score: 92,
          passed: true,
          totalErrors: 2,
          minorErrors: 2,
          mediumErrors: 0,
          graveErrors: 0,
          veryGraveErrors: 0,
          compliantCount: 9,
          distanceM: 1260,
          elapsedSec: 124,
        },
        status: 'open',
        createdAt: new Date(now - 3600000 * 5).toISOString(),
      },
      {
        code: 'VR-5P2T',
        challengerName: 'Tiago Fernandes',
        countryId: 'cv',
        countryCode: 'CV',
        countryName: 'Cabo Verde',
        routeId: 'full_exam',
        routeName: 'Exame Prático Completo (1+1 Vias) · Cabo Verde',
        challengerResult: {
          driverName: 'Tiago Fernandes',
          score: 88,
          passed: true,
          totalErrors: 3,
          minorErrors: 2,
          mediumErrors: 1,
          graveErrors: 0,
          veryGraveErrors: 0,
          compliantCount: 12,
          distanceM: 2410,
          elapsedSec: 198,
        },
        status: 'open',
        createdAt: new Date(now - 3600000 * 2).toISOString(),
      },
    ],
  };
}

let storeCache: CompetitionStoreData | null = null;

function loadStore(): CompetitionStoreData {
  if (storeCache) return storeCache;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as CompetitionStoreData;
      if (parsed && Array.isArray(parsed.leaderboard) && Array.isArray(parsed.challenges)) {
        storeCache = parsed;
        return storeCache;
      }
    }
  } catch {
    // Fall back to fresh seed data if disk file is corrupted
  }
  storeCache = createSeedData();
  saveStore(storeCache);
  return storeCache;
}

function saveStore(data: CompetitionStoreData): void {
  storeCache = data;
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only filesystems; in-memory store still works
  }
}

export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.graveErrors !== b.graveErrors) return a.graveErrors - b.graveErrors;
    if (a.totalErrors !== b.totalErrors) return a.totalErrors - b.totalErrors;
    if (b.compliantCount !== a.compliantCount) return b.compliantCount - a.compliantCount;
    return a.elapsedSec - b.elapsedSec;
  });
}

export function compareDuelRuns(
  challenger: DuelRunSummary,
  opponent: DuelRunSummary,
): { winner: 'challenger' | 'opponent' | 'tie'; reason: string } {
  if (challenger.passed !== opponent.passed) {
    return challenger.passed
      ? { winner: 'challenger', reason: `${challenger.driverName} foi aprovado no percurso.` }
      : { winner: 'opponent', reason: `${opponent.driverName} foi aprovado no percurso.` };
  }
  if (challenger.score !== opponent.score) {
    return challenger.score > opponent.score
      ? {
          winner: 'challenger',
          reason: `Maior pontuação final (${challenger.score} vs ${opponent.score} pts).`,
        }
      : {
          winner: 'opponent',
          reason: `Maior pontuação final (${opponent.score} vs ${challenger.score} pts).`,
        };
  }
  const cSevere = challenger.graveErrors + challenger.veryGraveErrors;
  const oSevere = opponent.graveErrors + opponent.veryGraveErrors;
  if (cSevere !== oSevere) {
    return cSevere < oSevere
      ? { winner: 'challenger', reason: `Menos infrações graves (${cSevere} vs ${oSevere}).` }
      : { winner: 'opponent', reason: `Menos infrações graves (${oSevere} vs ${cSevere}).` };
  }
  if (challenger.totalErrors !== opponent.totalErrors) {
    return challenger.totalErrors < opponent.totalErrors
      ? {
          winner: 'challenger',
          reason: `Menos erros totais (${challenger.totalErrors} vs ${opponent.totalErrors}).`,
        }
      : {
          winner: 'opponent',
          reason: `Menos erros totais (${opponent.totalErrors} vs ${challenger.totalErrors}).`,
        };
  }
  if (challenger.compliantCount !== opponent.compliantCount) {
    return challenger.compliantCount > opponent.compliantCount
      ? {
          winner: 'challenger',
          reason: `Mais sinais e regras cumpridos (${challenger.compliantCount} vs ${opponent.compliantCount}).`,
        }
      : {
          winner: 'opponent',
          reason: `Mais sinais e regras cumpridos (${opponent.compliantCount} vs ${challenger.compliantCount}).`,
        };
  }
  if (Math.abs(challenger.elapsedSec - opponent.elapsedSec) >= 1) {
    return challenger.elapsedSec < opponent.elapsedSec
      ? { winner: 'challenger', reason: 'Empate técnico decidido pelo tempo de percurso.' }
      : { winner: 'opponent', reason: 'Empate técnico decidido pelo tempo de percurso.' };
  }
  return { winner: 'tie', reason: 'Empate perfeito em pontuação, regras e tempo!' };
}

export function getTopLeaderboard(routeId?: string): LeaderboardEntry[] {
  const data = loadStore();
  const filtered =
    routeId && routeId !== 'all'
      ? data.leaderboard.filter((e) => e.routeId === routeId)
      : data.leaderboard;
  return sortLeaderboard(filtered).slice(0, 10);
}

export function addLeaderboardEntry(
  entry: Omit<LeaderboardEntry, 'id' | 'createdAt'>,
): { entries: LeaderboardEntry[]; entry: LeaderboardEntry; rankPosition: number | null } {
  const data = loadStore();
  const created: LeaderboardEntry = {
    ...entry,
    id: `lb-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };

  // Keep best 60 overall entries on disk so per-route Top 10 also stays rich
  const nextAll = sortLeaderboard([created, ...data.leaderboard]).slice(0, 60);
  saveStore({ ...data, leaderboard: nextAll });

  const top10 = nextAll.slice(0, 10);
  const idx = top10.findIndex((e) => e.id === created.id);
  return {
    entries: top10,
    entry: created,
    rankPosition: idx >= 0 ? idx + 1 : null,
  };
}

function generateChallengeCode(existing: Set<string>): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const code = `VR-${suffix}`;
    if (!existing.has(code)) return code;
  }
  return `VR-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function listChallenges(): StudentChallenge[] {
  const data = loadStore();
  return [...data.challenges].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function getChallengeByCode(code: string): StudentChallenge | null {
  const norm = code.trim().toUpperCase();
  const data = loadStore();
  return data.challenges.find((c) => c.code.toUpperCase() === norm) ?? null;
}

export function createStudentChallenge(input: {
  challengerName: string;
  countryId: string;
  countryCode: string;
  countryName: string;
  routeId: string;
  routeName: string;
  challengerResult: DuelRunSummary;
}): StudentChallenge {
  const data = loadStore();
  const existingCodes = new Set(data.challenges.map((c) => c.code));
  const challenge: StudentChallenge = {
    code: generateChallengeCode(existingCodes),
    challengerName: input.challengerName,
    countryId: input.countryId,
    countryCode: input.countryCode,
    countryName: input.countryName,
    routeId: input.routeId,
    routeName: input.routeName,
    challengerResult: input.challengerResult,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  const nextChallenges = [challenge, ...data.challenges].slice(0, 40);
  saveStore({ ...data, challenges: nextChallenges });
  return challenge;
}

export function completeStudentChallenge(
  code: string,
  opponentResult: DuelRunSummary,
): StudentChallenge | null {
  const norm = code.trim().toUpperCase();
  const data = loadStore();
  const idx = data.challenges.findIndex((c) => c.code.toUpperCase() === norm);
  if (idx < 0) return null;

  const target = data.challenges[idx];
  const verdict = compareDuelRuns(target.challengerResult, opponentResult);
  const updated: StudentChallenge = {
    ...target,
    opponentName: opponentResult.driverName,
    opponentResult,
    winner: verdict.winner,
    winnerReason: verdict.reason,
    status: 'completed',
    completedAt: new Date().toISOString(),
  };
  const nextChallenges = [...data.challenges];
  nextChallenges[idx] = updated;
  saveStore({ ...data, challenges: nextChallenges });
  return updated;
}
