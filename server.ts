import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  DecisionEngineError,
  evaluateExamAnalysis,
  evaluateIncidentReview,
  evaluateLiveDriving,
  evaluateRuleCheck,
  pingLayaServer,
  type ExamAnalysisInput,
  type IncidentReviewInput,
  type LiveDrivingInput,
} from './src/server/decisionEngine';
import {
  addLeaderboardEntry,
  completeStudentChallenge,
  createStudentChallenge,
  getChallengeByCode,
  getTopLeaderboard,
  listChallenges,
  type DuelRunSummary,
} from './src/server/competitionStore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_MOODS = new Set(['guide', 'praise', 'warning', 'urgent']);
const ALLOWED_LANGS = new Set([
  'pt-PT',
  'pt-BR',
  'pt-CV',
  'pt-AO',
  'pt-MZ',
  'pt-ST',
  'pt-GW',
  'pt-TL',
]);

// Ordered Gemini 3.8 neural TTS models (separate free-tier daily quota buckets)
const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

// Per-model quota circuit breaker so an exhausted model is not hammered repeatedly
const modelQuotaBlockedUntil = new Map<string, number>();

// Persistent disk + in-memory LRU cache so generated WAVs survive restarts and save quota
const MAX_TTS_CACHE = 128;
const ttsCache = new Map<string, Buffer>();
const TTS_DISK_CACHE_DIR = path.join(os.tmpdir(), 'viareal_tts_cache');
try {
  fs.mkdirSync(TTS_DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore if tmpdir is unavailable; in-memory cache still works
}

// Lightweight sliding-window rate limiter per IP for uncached TTS generations
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 45;
const rateTracker = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateTracker.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQ) {
    rateTracker.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateTracker.set(ip, timestamps);
  return false;
}

function getDiskCachePath(key: string): string {
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  return path.join(TTS_DISK_CACHE_DIR, `${hash}.wav`);
}

function getCachedAudio(key: string): Buffer | undefined {
  const hit = ttsCache.get(key);
  if (hit) {
    // Refresh LRU order
    ttsCache.delete(key);
    ttsCache.set(key, hit);
    return hit;
  }
  try {
    const filePath = getDiskCachePath(key);
    if (fs.existsSync(filePath)) {
      const diskBuf = fs.readFileSync(filePath);
      if (diskBuf.length >= 44 && diskBuf.subarray(0, 4).toString('ascii') === 'RIFF') {
        setMemoryCachedAudio(key, diskBuf);
        return diskBuf;
      }
    }
  } catch {
    // Ignore disk read errors
  }
  return undefined;
}

function setMemoryCachedAudio(key: string, buf: Buffer): void {
  if (ttsCache.has(key)) {
    ttsCache.delete(key);
  } else if (ttsCache.size >= MAX_TTS_CACHE) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, buf);
}

function setCachedAudio(key: string, buf: Buffer): void {
  setMemoryCachedAudio(key, buf);
  try {
    fs.writeFileSync(getDiskCachePath(key), buf);
  } catch {
    // Non-fatal if disk cache cannot be written
  }
}

function isQuotaError(err: unknown): boolean {
  const apiErr = err as { status?: number; code?: number; message?: string };
  if (apiErr?.status === 429 || apiErr?.code === 429) return true;
  const msg = String(apiErr?.message ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Quota exceeded') ||
    msg.includes('"code":429')
  );
}

function parseRetryDelayMs(err: unknown): number {
  const msg = String((err as { message?: string })?.message ?? '');
  const match = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(Math.max(secs * 1000, 60_000), 6 * 60 * 60_000);
    }
  }
  return 15 * 60_000;
}

function buildInstructorStyle(mood: string, speechLang: string): string {
  const accent =
    speechLang === 'pt-BR'
      ? 'natural Brazilian Portuguese'
      : 'natural European and Lusophone Portuguese (clear, warm articulation)';

  switch (mood) {
    case 'praise':
      return `Warm, encouraging, friendly male driving instructor speaking ${accent} from the passenger seat of a car, genuinely pleased with the student`;
    case 'warning':
      return `Calm, attentive, firm male driving instructor speaking ${accent} inside a car, giving a timely and helpful road safety reminder`;
    case 'urgent':
      return `Clear, alert, authoritative yet composed male driving instructor speaking ${accent} inside a car, flagging an immediate traffic rule`;
    default:
      return `Calm, reassuring, experienced male driving instructor speaking ${accent} conversationally from the passenger seat during a practical driving lesson`;
  }
}

function ensureWavBuffer(raw: Buffer, mimeType?: string): Buffer {
  // Gemini 3.8 unary TTS normally returns a complete WAV file starting with 'RIFF'.
  if (raw.length >= 12 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
    return raw;
  }
  // If raw PCM (audio/L16;rate=24000) is ever returned, prepend a standard 44-byte RIFF WAV header.
  const rateMatch = mimeType?.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + raw.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(raw.length, 40);
  return Buffer.concat([header, raw]);
}

let geminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '24kb' }));

  const cleanStr = (v: unknown, maxLen: number, fallback = ''): string => {
    if (typeof v !== 'string') return fallback;
    return v
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  };

  const clampNum = (v: unknown, min: number, max: number, fallback = 0): number => {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };

  const handleDecisionError = (res: express.Response, err: unknown) => {
    if (err instanceof DecisionEngineError) {
      res.status(err.statusCode).json({ code: err.code, error: err.message });
      return;
    }
    res.status(502).json({
      code: 'DECISION_ERROR',
      error: 'Falha temporária no motor de decisões.',
    });
  };

  // System-1 Real-Time Driving Triage (Laya Open-Source or Free-Tier Gemini Decisions)
  app.post('/api/decisions/live-driving', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`dec:${clientIp}`)) {
      res.status(429).json({ code: 'RATE_LIMITED', error: 'Demasiados pedidos de análise.' });
      return;
    }
    const b = req.body ?? {};
    const countryName = cleanStr(b.countryName, 64, 'Cabo Verde');
    const recentRaw = Array.isArray(b.recentEvents) ? b.recentEvents.slice(0, 6) : [];
    const payload: LiveDrivingInput = {
      countryName,
      sessionMode: b.sessionMode === 'guided' ? 'guided' : 'exam',
      roadContext: cleanStr(b.roadContext, 32, 'main'),
      zoneName: cleanStr(b.zoneName, 96, 'Via Urbana'),
      speedKmh: clampNum(b.speedKmh, 0, 260, 0),
      activeSpeedLimit: clampNum(b.activeSpeedLimit, 10, 180, 50),
      isSpeeding: Boolean(b.isSpeeding),
      isOffRoad: Boolean(b.isOffRoad),
      isReversing: Boolean(b.isReversing),
      activeManeuver: cleanStr(b.activeManeuver, 32, 'cruising'),
      blinkerLeft: Boolean(b.blinkerLeft),
      blinkerRight: Boolean(b.blinkerRight),
      headlightMode:
        b.headlightMode === 'dipped' || b.headlightMode === 'low'
          ? 'dipped'
          : b.headlightMode === 'high'
            ? 'high'
            : 'off',
      mandatoryLightsActive: Boolean(b.mandatoryLightsActive),
      noOvertakeActive: Boolean(b.noOvertakeActive),
      noHornActive: Boolean(b.noHornActive),
      nearSlowVehicleAhead: Boolean(b.nearSlowVehicleAhead),
      upcomingSignLabel: b.upcomingSignLabel ? cleanStr(b.upcomingSignLabel, 96) : null,
      upcomingSignDistanceM:
        b.upcomingSignDistanceM !== null && b.upcomingSignDistanceM !== undefined
          ? clampNum(b.upcomingSignDistanceM, 0, 300, 0)
          : null,
      upcomingLightState:
        b.upcomingLightState === 'green' ||
        b.upcomingLightState === 'amber' ||
        b.upcomingLightState === 'red'
          ? b.upcomingLightState
          : null,
      upcomingLightDistanceM:
        b.upcomingLightDistanceM !== null && b.upcomingLightDistanceM !== undefined
          ? clampNum(b.upcomingLightDistanceM, 0, 300, 0)
          : null,
      score: clampNum(b.score, 0, 100, 100),
      recentEvents: recentRaw.map((e: Record<string, unknown>) => ({
        title: cleanStr(e?.title, 96),
        severity: cleanStr(e?.severity, 24),
      })),
    };

    const preferredBackend: 'auto' | 'gemini-decision-1' =
      b.preferredBackend === 'gemini-decision-1' ? 'gemini-decision-1' : 'auto';

    try {
      const decision = await evaluateLiveDriving(payload, { preferredBackend });
      res.setHeader('Cache-Control', 'no-store');
      res.json(decision);
    } catch (err) {
      handleDecisionError(res, err);
    }
  });

  // System-1 Incident & Fault Review
  app.post('/api/decisions/incident-review', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`dec:${clientIp}`)) {
      res.status(429).json({ code: 'RATE_LIMITED', error: 'Demasiados pedidos de análise.' });
      return;
    }
    const b = req.body ?? {};
    const eventTitle = cleanStr(b.eventTitle, 120);
    if (!eventTitle) {
      res.status(400).json({ error: 'Evento de trânsito inválido.' });
      return;
    }
    const payload: IncidentReviewInput = {
      countryName: cleanStr(b.countryName, 64, 'Cabo Verde'),
      eventTitle,
      eventDetail: cleanStr(b.eventDetail, 260),
      severity: cleanStr(b.severity, 24, 'minor'),
      speedKmh: clampNum(b.speedKmh, 0, 260, 0),
      activeSpeedLimit: clampNum(b.activeSpeedLimit, 10, 180, 50),
      zoneName: cleanStr(b.zoneName, 96, 'Via Urbana'),
      activeManeuver: cleanStr(b.activeManeuver, 32, 'cruising'),
      blinkerLeft: Boolean(b.blinkerLeft),
      blinkerRight: Boolean(b.blinkerRight),
    };

    try {
      const decision = await evaluateIncidentReview(payload);
      res.setHeader('Cache-Control', 'no-store');
      res.json(decision);
    } catch (err) {
      handleDecisionError(res, err);
    }
  });

  // System-1 End-of-Exam Calibrated Competence Analysis
  app.post('/api/decisions/exam-analysis', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`dec:${clientIp}`)) {
      res.status(429).json({ code: 'RATE_LIMITED', error: 'Demasiados pedidos de análise.' });
      return;
    }
    const b = req.body ?? {};
    const rawEvents = Array.isArray(b.events) ? b.events.slice(0, 40) : [];
    const countsRaw = b.counts ?? {};
    const payload: ExamAnalysisInput = {
      countryName: cleanStr(b.countryName, 64, 'Cabo Verde'),
      routeName: cleanStr(b.routeName, 120, 'Exame Prático'),
      sessionMode: b.sessionMode === 'guided' ? 'guided' : 'exam',
      score: clampNum(b.score, 0, 100, 0),
      passed: Boolean(b.passed),
      distanceM: clampNum(b.distanceM, 0, 50000, 0),
      elapsedSec: clampNum(b.elapsedSec, 0, 7200, 0),
      counts: {
        compliant: clampNum(countsRaw.compliant, 0, 500, 0),
        minor: clampNum(countsRaw.minor, 0, 500, 0),
        medium: clampNum(countsRaw.medium, 0, 500, 0),
        grave: clampNum(countsRaw.grave, 0, 500, 0),
        veryGrave: clampNum(countsRaw.veryGrave, 0, 500, 0),
      },
      events: rawEvents.map((e: Record<string, unknown>) => ({
        distanceM: clampNum(e?.distanceM, 0, 50000, 0),
        severity: cleanStr(e?.severity, 24),
        title: cleanStr(e?.title, 120),
        detail: cleanStr(e?.detail, 240),
      })),
    };

    try {
      const decision = await evaluateExamAnalysis(payload);
      res.setHeader('Cache-Control', 'no-store');
      res.json(decision);
    } catch (err) {
      handleDecisionError(res, err);
    }
  });

  // System-1 Traffic Code Scenario Verifier (for Manual)
  app.post('/api/decisions/rule-check', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`dec:${clientIp}`)) {
      res.status(429).json({ code: 'RATE_LIMITED', error: 'Demasiados pedidos de verificação.' });
      return;
    }
    const b = req.body ?? {};
    const question = cleanStr(b.question, 360);
    if (question.length < 6) {
      res.status(400).json({ error: 'Descreva uma situação de trânsito com pelo menos 6 caracteres.' });
      return;
    }

    try {
      const decision = await evaluateRuleCheck({
        countryName: cleanStr(b.countryName, 64, 'Cabo Verde'),
        question,
        speedsSummary: cleanStr(b.speedsSummary, 400),
        rulesSummary: cleanStr(b.rulesSummary, 500),
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(decision);
    } catch (err) {
      handleDecisionError(res, err);
    }
  });

  // Safe Server-Side Laya Diagnostic Ping (reads only process.env LAYA_API_URL & LAYA_API_KEY)
  app.post('/api/decisions/laya-ping', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`ping:${clientIp}`)) {
      res.status(429).json({
        ok: false,
        configured: true,
        hasApiKey: false,
        healthStatus: null,
        authStatus: 429,
        unauthBlocked: null,
        latencyMs: 0,
        fallbackReady: false,
        message: 'Demasiados testes de diagnóstico seguidos. Aguarde alguns segundos.',
      });
      return;
    }
    try {
      const result = await pingLayaServer();
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch {
      res.status(502).json({
        ok: false,
        configured: false,
        hasApiKey: false,
        healthStatus: null,
        authStatus: null,
        unauthBlocked: null,
        latencyMs: 0,
        fallbackReady: false,
        message: 'Erro interno ao executar o teste de ligação ao servidor Laya.',
      });
    }
  });

  // ==================== TOP 10 LEADERBOARD & STUDENT CHALLENGES ====================

  const sanitizeDuelSummary = (raw: unknown, fallbackName = 'Condutor'): DuelRunSummary => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const minorErrors = clampNum(r.minorErrors, 0, 200, 0);
    const mediumErrors = clampNum(r.mediumErrors, 0, 200, 0);
    const graveErrors = clampNum(r.graveErrors, 0, 200, 0);
    const veryGraveErrors = clampNum(r.veryGraveErrors, 0, 200, 0);
    const totalErrors = clampNum(
      r.totalErrors,
      0,
      400,
      minorErrors + mediumErrors + graveErrors + veryGraveErrors,
    );
    return {
      driverName: cleanStr(r.driverName, 36, fallbackName) || fallbackName,
      score: clampNum(r.score, 0, 100, 0),
      passed: Boolean(r.passed),
      totalErrors,
      minorErrors,
      mediumErrors,
      graveErrors,
      veryGraveErrors,
      compliantCount: clampNum(r.compliantCount, 0, 400, 0),
      distanceM: clampNum(r.distanceM, 0, 50000, 0),
      elapsedSec: clampNum(r.elapsedSec, 1, 7200, 60),
    };
  };

  app.get('/api/competition/leaderboard', (req, res) => {
    const routeId = typeof req.query.routeId === 'string' ? cleanStr(req.query.routeId, 48) : 'all';
    res.setHeader('Cache-Control', 'no-store');
    res.json({ entries: getTopLeaderboard(routeId || 'all') });
  });

  app.post('/api/competition/leaderboard', (req, res) => {
    const b = req.body ?? {};
    const driverName = cleanStr(b.driverName, 36);
    if (driverName.length < 2) {
      res.status(400).json({ error: 'Indique um nome com pelo menos 2 caracteres.' });
      return;
    }
    const result = addLeaderboardEntry({
      driverName,
      countryId: cleanStr(b.countryId, 24, 'cv'),
      countryCode: cleanStr(b.countryCode, 4, 'CV').toUpperCase(),
      countryName: cleanStr(b.countryName, 48, 'Cabo Verde'),
      routeId: cleanStr(b.routeId, 48, 'full_exam'),
      routeName: cleanStr(b.routeName, 120, 'Exame Prático Completo'),
      score: clampNum(b.score, 0, 100, 0),
      totalErrors: clampNum(b.totalErrors, 0, 400, 0),
      graveErrors: clampNum(b.graveErrors, 0, 200, 0),
      compliantCount: clampNum(b.compliantCount, 0, 400, 0),
      elapsedSec: clampNum(b.elapsedSec, 1, 7200, 60),
      passed: Boolean(b.passed),
      rankTitle: cleanStr(b.rankTitle, 48, 'Recruta do Volante'),
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  });

  app.get('/api/competition/challenges', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ challenges: listChallenges() });
  });

  app.get('/api/competition/challenges/:code', (req, res) => {
    const code = cleanStr(req.params.code, 16);
    const challenge = getChallengeByCode(code);
    if (!challenge) {
      res.status(404).json({ error: 'Código de desafio não encontrado.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ challenge });
  });

  app.post('/api/competition/challenges', (req, res) => {
    const b = req.body ?? {};
    const challengerName = cleanStr(b.challengerName, 36);
    if (challengerName.length < 2) {
      res.status(400).json({ error: 'Indique o nome do aluno desafiador.' });
      return;
    }
    const summary = sanitizeDuelSummary(b.challengerResult, challengerName);
    const challenge = createStudentChallenge({
      challengerName,
      countryId: cleanStr(b.countryId, 24, 'cv'),
      countryCode: cleanStr(b.countryCode, 4, 'CV').toUpperCase(),
      countryName: cleanStr(b.countryName, 48, 'Cabo Verde'),
      routeId: cleanStr(b.routeId, 48, 'urban_practice'),
      routeName: cleanStr(b.routeName, 120, 'Treino Urbano'),
      challengerResult: summary,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ challenge });
  });

  app.post('/api/competition/challenges/:code/complete', (req, res) => {
    const code = cleanStr(req.params.code, 16);
    const b = req.body ?? {};
    const opponentResult = sanitizeDuelSummary(b.opponentResult, 'Desafiado');
    const updated = completeStudentChallenge(code, opponentResult);
    if (!updated) {
      res.status(404).json({ error: 'Desafio não encontrado.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ challenge: updated });
  });

  app.post('/api/instructor/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const cleanedText = rawText
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanedText || cleanedText.length > 420) {
      res.status(400).json({
        error: 'Texto de instrução inválido ou demasiado longo.',
      });
      return;
    }

    const mood =
      typeof req.body?.mood === 'string' && ALLOWED_MOODS.has(req.body.mood)
        ? req.body.mood
        : 'guide';
    const speechLang =
      typeof req.body?.speechLang === 'string' && ALLOWED_LANGS.has(req.body.speechLang)
        ? req.body.speechLang
        : 'pt-PT';

    const cacheKey = `${speechLang}|${mood}|${cleanedText}`;
    const cached = getCachedAudio(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(cached);
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Demasiados pedidos de voz. Tente novamente em instantes.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'UNAVAILABLE',
        error: 'Serviço de voz realista indisponível: chave GEMINI_API_KEY não configurada.',
      });
      return;
    }

    const style = buildInstructorStyle(mood, speechLang);
    const now = Date.now();
    let sawQuotaExhausted = false;
    let earliestRetryAt = Number.POSITIVE_INFINITY;
    let lastNonQuotaErr: { status?: number; message?: string } | null = null;

    for (const model of TTS_MODELS) {
      const blockedUntil = modelQuotaBlockedUntil.get(model) ?? 0;
      if (blockedUntil > now) {
        sawQuotaExhausted = true;
        earliestRetryAt = Math.min(earliestRetryAt, blockedUntil);
        continue;
      }

      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanedText,
                  speechMetadata: { style },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: 'Charon',
                },
              },
            },
          },
        });

        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const base64Audio = inlineData?.data;

        if (!base64Audio) {
          lastNonQuotaErr = { status: 502, message: 'Resposta de áudio vazia.' };
          continue;
        }

        const wavBuffer = ensureWavBuffer(Buffer.from(base64Audio, 'base64'), inlineData?.mimeType);
        setCachedAudio(cacheKey, wavBuffer);

        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.send(wavBuffer);
        return;
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          const cooldownMs = parseRetryDelayMs(err);
          const until = Date.now() + cooldownMs;
          modelQuotaBlockedUntil.set(model, until);
          sawQuotaExhausted = true;
          earliestRetryAt = Math.min(earliestRetryAt, until);
          console.warn(
            `[TTS] Quota diária gratuita atingida em ${model}. Pausa de ${Math.round(cooldownMs / 60_000)} min.`,
          );
          continue;
        }
        const apiErr = err as { status?: number; message?: string };
        lastNonQuotaErr = apiErr;
        console.warn(`[TTS] Falha ao gerar voz em ${model}:`, apiErr?.status ?? 'ERR');
      }
    }

    if (sawQuotaExhausted && !lastNonQuotaErr) {
      const retryAfterSec = Math.max(
        60,
        Math.round(((Number.isFinite(earliestRetryAt) ? earliestRetryAt : Date.now() + 900_000) - Date.now()) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        code: 'QUOTA_EXHAUSTED',
        retryAfterSec,
        error: 'Quota gratuita da voz neural atingida · a usar voz do navegador.',
      });
      return;
    }

    const status = typeof lastNonQuotaErr?.status === 'number' ? lastNonQuotaErr.status : 502;
    res.status(status >= 400 && status < 600 ? status : 502).json({
      code: 'TTS_ERROR',
      error: 'Falha temporária na voz neural · a usar voz do navegador.',
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ViaReal 3D server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
