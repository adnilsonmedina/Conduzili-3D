import { GoogleGenAI } from '@google/genai';

export type DecisionBackendId = 'laya' | 'laya-verified' | 'gemini-decision-1';

export interface NoulDecision {
  probability: number;
  confidence: number;
  yes: boolean;
}

export interface ChoiceDecision<T extends string = string> {
  choice: T;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface ScoreDecision {
  score: number;
  maxScore: number;
  normalized: number;
  confidence: number;
  topLabel: string;
}

export interface LiveDrivingInput {
  countryName: string;
  sessionMode: 'exam' | 'guided';
  roadContext: string;
  zoneName: string;
  speedKmh: number;
  activeSpeedLimit: number;
  isSpeeding: boolean;
  isOffRoad: boolean;
  isReversing: boolean;
  activeManeuver: string;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  headlightMode: 'off' | 'dipped' | 'high';
  mandatoryLightsActive: boolean;
  noOvertakeActive: boolean;
  noHornActive: boolean;
  nearSlowVehicleAhead: boolean;
  upcomingSignLabel: string | null;
  upcomingSignDistanceM: number | null;
  upcomingLightState: 'green' | 'amber' | 'red' | null;
  upcomingLightDistanceM: number | null;
  score: number;
  recentEvents: Array<{ title: string; severity: string }>;
}

export interface LiveDrivingDecision {
  engine: DecisionBackendId;
  latencyMs: number;
  immediateHazard: NoulDecision;
  coachingFocus: ChoiceDecision<
    | 'speed_control'
    | 'priority_yield'
    | 'lane_discipline'
    | 'signaling_blinkers'
    | 'lighting_visibility'
    | 'defensive_anticipation'
    | 'balanced'
  >;
  defensiveScore: ScoreDecision;
  urgency: ChoiceDecision<'silent' | 'calm_guide' | 'firm_warning' | 'urgent_alert'>;
}

export interface IncidentReviewInput {
  countryName: string;
  eventTitle: string;
  eventDetail: string;
  severity: string;
  speedKmh: number;
  activeSpeedLimit: number;
  zoneName: string;
  activeManeuver: string;
  blinkerLeft: boolean;
  blinkerRight: boolean;
}

export interface IncidentReviewDecision {
  engine: DecisionBackendId;
  latencyMs: number;
  driverCulpable: NoulDecision;
  incidentGravity: ScoreDecision;
  pedagogicalAction: ChoiceDecision<
    | 'reassure_no_fault'
    | 'explain_priority_rule'
    | 'explain_speed_distance'
    | 'explain_signaling_lane'
    | 'explain_mandatory_stop'
    | 'explain_lighting_horn'
  >;
}

export interface ExamAnalysisInput {
  countryName: string;
  routeName: string;
  sessionMode: 'exam' | 'guided';
  score: number;
  passed: boolean;
  distanceM: number;
  elapsedSec: number;
  counts: {
    compliant: number;
    minor: number;
    medium: number;
    grave: number;
    veryGrave: number;
  };
  events: Array<{
    distanceM: number;
    severity: string;
    title: string;
    detail: string;
  }>;
}

export interface ExamAnalysisDecision {
  engine: DecisionBackendId;
  latencyMs: number;
  examReadiness: NoulDecision;
  speedDiscipline: ScoreDecision;
  priorityPedestrians: ScoreDecision;
  signalingLanes: ScoreDecision;
  defensiveSafety: ScoreDecision;
  primaryTrainingFocus: ChoiceDecision<
    | 'stop_and_red_lights'
    | 'pedestrians_and_priority'
    | 'speed_moderation'
    | 'roundabouts_and_signaling'
    | 'lane_and_overtaking'
    | 'ready_for_real_exam'
  >;
}

export interface RuleCheckInput {
  countryName: string;
  question: string;
  speedsSummary: string;
  rulesSummary: string;
}

export interface RuleCheckDecision {
  engine: DecisionBackendId;
  latencyMs: number;
  doubleChecked?: boolean;
  legalBasis?: string;
  maneuverAllowed: NoulDecision;
  legalRisk: ScoreDecision;
  ruleCategory: ChoiceDecision<
    | 'velocidade'
    | 'prioridade_cedencia'
    | 'peoes_passadeira'
    | 'rotundas'
    | 'ultrapassagem_linhas'
    | 'sinalizacao_luzes_buzina'
    | 'paragem_estacionamento'
    | 'semaforos_stop'
    | 'outro'
  >;
}

export interface LayaPingResult {
  ok: boolean;
  configured: boolean;
  hasApiKey: boolean;
  healthStatus: number | null;
  authStatus: number | null;
  unauthBlocked: boolean | null;
  latencyMs: number;
  fallbackReady: boolean;
  message: string;
  detail?: string;
}

type QuestionSpec =
  | {
      type: 'noul';
      instructions: string;
      criteria?: { true_description?: string; false_description?: string };
    }
  | {
      type: 'choice';
      instructions: string;
      criteria: Record<string, string>;
    }
  | {
      type: 'score';
      instructions: string;
      criteria: string[];
    };

type NormalizedAnswers = Record<string, NoulDecision | ChoiceDecision | ScoreDecision>;

export class DecisionEngineError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'DECISION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

let decisionsAiClient: GoogleGenAI | null = null;

function getDecisionsAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!decisionsAiClient) {
    decisionsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return decisionsAiClient;
}

function getConfiguredLayaUrl(): string | null {
  const raw = process.env.LAYA_API_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function clampProb(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0.01, Math.min(0.99, v));
}

/**
 * Executes a batched System-1 decision query against an open-source `laya-serve` HTTP endpoint
 * (`POST ${LAYA_API_URL}/v1/systemone`) using Laya / Jev wire protocol (`{ state, questions, model }`).
 * Supports optional `LAYA_API_KEY` Bearer token hardening for VPS / Coolify deployments.
 */
async function runWithLayaServer(
  layaBaseUrl: string,
  stateText: string,
  questions: Record<string, QuestionSpec>,
  timeoutMs = 15_000,
): Promise<{ answers: NormalizedAnswers; engine: DecisionBackendId }> {
  const layaQuestions: Record<string, unknown> = {};
  for (const [key, q] of Object.entries(questions)) {
    if (q.type === 'noul') {
      const layaCriteria: Record<string, string> = {};
      if (q.criteria?.true_description) layaCriteria.true = q.criteria.true_description;
      if (q.criteria?.false_description) layaCriteria.false = q.criteria.false_description;
      layaQuestions[key] = {
        type: 'noul',
        instructions: q.instructions,
        ...(Object.keys(layaCriteria).length > 0 ? { criteria: layaCriteria } : {}),
      };
    } else if (q.type === 'choice') {
      layaQuestions[key] = {
        type: 'choice',
        instructions: q.instructions,
        criteria: q.criteria,
      };
    } else {
      layaQuestions[key] = {
        type: 'score',
        instructions: q.instructions,
        criteria: q.criteria,
      };
    }
  }

  const endpoint = layaBaseUrl.endsWith('/v1/systemone')
    ? layaBaseUrl
    : `${layaBaseUrl}/v1/systemone`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const layaApiKey = process.env.LAYA_API_KEY?.trim();
  if (layaApiKey) {
    headers.Authorization = `Bearer ${layaApiKey}`;
  }

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ state: stateText, questions: layaQuestions, model: 'auto' }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new DecisionEngineError(
      `Servidor open-source Laya indisponível (${(err as Error)?.message || 'timeout'}).`,
      503,
      'LAYA_UNREACHABLE',
    );
  }

  if (res.status !== 200) {
    let errHint = '';
    try {
      const txt = await res.text();
      errHint = txt.slice(0, 240);
    } catch {
      // ignore body read error
    }
    if (errHint) {
      console.warn(`[Laya] HTTP ${res.status}:`, errHint);
    }
    throw new DecisionEngineError(
      `Servidor Laya devolveu erro HTTP ${res.status}.`,
      res.status >= 400 && res.status < 600 ? res.status : 502,
      'LAYA_HTTP_ERROR',
    );
  }

  const rawPayload = (await res.json()) as {
    answers?: Record<string, Record<string, unknown>>;
    results?: Record<string, Record<string, unknown>>;
  };
  const rawAnswers = rawPayload.answers ?? rawPayload.results;
  if (!rawAnswers || typeof rawAnswers !== 'object') {
    throw new DecisionEngineError('Resposta inválida do servidor Laya.', 502, 'LAYA_INVALID_RESPONSE');
  }

  const normalized: NormalizedAnswers = {};
  for (const [key, q] of Object.entries(questions)) {
    const ans = rawAnswers[key];
    if (!ans) {
      throw new DecisionEngineError(`Resposta Laya incompleta para "${key}".`, 502, 'LAYA_INCOMPLETE');
    }

    if (q.type === 'noul') {
      const prob = clampProb(
        typeof ans.noul === 'number'
          ? ans.noul
          : typeof ans.probability === 'number'
            ? ans.probability
            : Number(ans.value ?? 0.5),
      );
      const conf =
        typeof ans.confidence === 'number' ? clampProb(ans.confidence) : Math.max(prob, 1 - prob);
      normalized[key] = { probability: prob, confidence: conf, yes: prob >= 0.5 };
    } else if (q.type === 'choice') {
      const probs =
        ans.probabilities && typeof ans.probabilities === 'object'
          ? (ans.probabilities as Record<string, number>)
          : {};
      const choiceVal =
        typeof ans.choice === 'string'
          ? ans.choice
          : typeof ans.label === 'string'
            ? ans.label
            : Object.keys(q.criteria)[0];
      const conf =
        typeof ans.confidence === 'number'
          ? clampProb(ans.confidence)
          : clampProb(probs[choiceVal] ?? 0.5);
      normalized[key] = { choice: choiceVal, confidence: conf, probabilities: probs };
    } else {
      const maxScore = Math.max(1, q.criteria.length - 1);
      const scoreVal = typeof ans.score === 'number' ? Math.max(0, Math.min(maxScore, ans.score)) : 0;
      const roundedIdx = Math.max(0, Math.min(maxScore, Math.round(scoreVal)));
      const conf = typeof ans.confidence === 'number' ? clampProb(ans.confidence) : 0.7;
      normalized[key] = {
        score: scoreVal,
        maxScore,
        normalized: scoreVal / maxScore,
        confidence: conf,
        topLabel: q.criteria[roundedIdx] ?? q.criteria[0],
      };
    }
  }

  return { answers: normalized, engine: 'laya' };
}

/**
 * Executes a batched System-1 calibrated decision query via Gemini Decisions API
 * (`gemini-decision-1`, zero generated output tokens, calibrated probabilities).
 */
async function runWithGeminiDecisions(
  stateText: string,
  questions: Record<string, QuestionSpec>,
): Promise<{ answers: NormalizedAnswers; engine: DecisionBackendId }> {
  const ai = getDecisionsAiClient();
  if (!ai) {
    throw new DecisionEngineError(
      'Motor de decisões indisponível: configure GEMINI_API_KEY ou LAYA_API_URL no servidor.',
      503,
      'UNAVAILABLE',
    );
  }

  let result;
  try {
    result = await ai.decisions.create({
      model: 'gemini-decision-1',
      input: [{ type: 'text', text: stateText }],
      questions,
    });
  } catch (err: unknown) {
    const apiErr = err as { status?: number; code?: number; message?: string };
    const status = typeof apiErr?.status === 'number' ? apiErr.status : 502;
    const msg = String(apiErr?.message ?? '');
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      throw new DecisionEngineError(
        'Limite de pedidos do motor de decisões atingido temporariamente.',
        429,
        'QUOTA_EXHAUSTED',
      );
    }
    throw new DecisionEngineError(
      'Falha ao consultar o motor de decisões em tempo real.',
      status >= 400 && status < 600 ? status : 502,
      'DECISION_UPSTREAM_ERROR',
    );
  }

  const rawAnswers = result.answers;
  if (!rawAnswers) {
    throw new DecisionEngineError(
      'A avaliação foi bloqueada ou devolveu resposta vazia.',
      400,
      'DECISION_BLOCKED',
    );
  }

  const normalized: NormalizedAnswers = {};
  for (const [key, q] of Object.entries(questions)) {
    const ans = rawAnswers[key];
    if (!ans) {
      throw new DecisionEngineError(`Resposta em falta para "${key}".`, 502, 'DECISION_INCOMPLETE');
    }

    if (q.type === 'noul' && ans.type === 'noul') {
      const prob = clampProb(ans.noul);
      normalized[key] = {
        probability: prob,
        confidence: clampProb(ans.confidence),
        yes: prob >= 0.5,
      };
    } else if (q.type === 'choice' && ans.type === 'choice') {
      normalized[key] = {
        choice: ans.choice,
        confidence: clampProb(ans.confidence),
        probabilities: ans.probabilities ?? {},
      };
    } else if (q.type === 'score' && ans.type === 'score') {
      const maxScore = Math.max(1, q.criteria.length - 1);
      const topEntry = Object.entries(ans.probabilities ?? {}).sort(([, a], [, b]) => b - a)[0]?.[0];
      const topIdx = topEntry !== undefined ? Number(topEntry) : Math.round(ans.score);
      const safeIdx = Number.isFinite(topIdx)
        ? Math.max(0, Math.min(maxScore, Math.round(topIdx)))
        : 0;
      const topLabel =
        (topEntry && ans.legend?.[topEntry]) || q.criteria[safeIdx] || q.criteria[0];
      normalized[key] = {
        score: ans.score,
        maxScore,
        normalized: Math.max(0, Math.min(1, ans.score / maxScore)),
        confidence: clampProb(ans.confidence),
        topLabel,
      };
    } else {
      throw new DecisionEngineError(`Tipo de resposta inesperado para "${key}".`, 502, 'DECISION_TYPE_MISMATCH');
    }
  }

  return { answers: normalized, engine: 'gemini-decision-1' };
}

// LRU cache for Traffic Code rule checks (avoids repeated CPU inference on identical questions)
const MAX_RULE_CACHE = 256;
const RULE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const ruleCheckCache = new Map<string, { value: RuleCheckDecision; expiresAt: number }>();

function getRuleCache(key: string): RuleCheckDecision | null {
  const hit = ruleCheckCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    ruleCheckCache.delete(key);
    return null;
  }
  ruleCheckCache.delete(key);
  ruleCheckCache.set(key, hit);
  return hit.value;
}

function setRuleCache(key: string, value: RuleCheckDecision): void {
  if (ruleCheckCache.has(key)) {
    ruleCheckCache.delete(key);
  } else if (ruleCheckCache.size >= MAX_RULE_CACHE) {
    const oldest = ruleCheckCache.keys().next().value;
    if (oldest) ruleCheckCache.delete(oldest);
  }
  ruleCheckCache.set(key, { value, expiresAt: Date.now() + RULE_CACHE_TTL_MS });
}

function selectFocusedTrafficContext(input: RuleCheckInput): string {
  const q = input.question.toLowerCase();
  const clauses: string[] = [];

  if (/velocidade|km\/h|localidade|autoestrada|via r[aá]pida|escola|obras|lento|depressa/.test(q)) {
    clauses.push(`Limites em ${input.countryName}: ${input.speedsSummary}`);
  }
  if (/passadeira|pe[oõ]es|pe[aã]o|escola|crian[cç]a/.test(q)) {
    clauses.push(
      'Regra oficial: é proibido ultrapassar junto ou imediatamente antes de passadeiras de peões (mesmo sem peões à vista), proibido parar/estacionar a menos de 5 m antes da passadeira e obrigatório ceder passagem aos peões.',
    );
  }
  if (/rotunda/.test(q)) {
    clauses.push(
      'Regra oficial: quem entra numa rotunda tem sempre de ceder passagem a quem já nela circula; é proibido parar ou estacionar no interior da rotunda; deve sinalizar com pisca direito antes de sair.',
    );
  }
  if (/m[aá]ximo|m[eé]dio|luz|farol|noite|t[uú]nel|buzina|sinal sonoro/.test(q)) {
    clauses.push(
      'Regra oficial: é proibido circular com máximos acesos quando se cruzam veículos em sentido contrário ou a curta distância atrás de outro veículo (encandeamento é contraordenação muito grave); médios obrigatórios à noite, ao anoitecer e em túneis; buzina proibida à noite dentro das localidades e em zonas silenciosas.',
    );
  }
  if (/ultrapass|linha cont[ií]nua|tra[cç]o cont[ií]nuo|faixa|direita|esquerda/.test(q)) {
    clauses.push(
      'Regra oficial: é proibido pisar ou transpor linha longitudinal contínua, proibido ultrapassar em passadeiras, cruzamentos, lombas ou curvas sem visibilidade, e obrigatório sinalizar previamente com pisca.',
    );
  }
  if (/stop|pare|sem[aá]foro|vermelho|amarelo|prioridade|cruzamento|entroncamento|ced[eê]ncia/.test(q)) {
    clauses.push(
      'Regra oficial: no sinal de paragem obrigatória (STOP) e no semáforo vermelho é obrigatório imobilizar totalmente o veículo antes da linha de paragem; nos cruzamentos sem sinalização aplica-se a prioridade à direita.',
    );
  }
  if (/estacionar|parar|paragem|berma/.test(q)) {
    clauses.push(
      'Regra oficial: é proibido parar ou estacionar em rotundas, passadeiras, a menos de 5 m de cruzamentos/passadeiras, em zonas de visibilidade reduzida ou onde exista sinal de proibição.',
    );
  }

  if (clauses.length === 0) {
    clauses.push(`${input.rulesSummary} ${input.speedsSummary}`);
  }
  return clauses.join(' ');
}

function getDeterministicLegalBasis(
  category: RuleCheckDecision['ruleCategory']['choice'],
  allowed: boolean,
  countryName: string,
): string {
  switch (category) {
    case 'peoes_passadeira':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, a manobra deve respeitar sempre a prioridade absoluta dos peões nas passadeiras e a moderação de velocidade em zonas escolares.`
        : `Segundo o Código de Estrada de ${countryName}, os peões têm prioridade absoluta na passadeira; é proibido ultrapassar junto ou antes da passagem para peões (mesmo sem peões visíveis) e proibido parar a menos de 5 metros.`;
    case 'rotundas':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, a circulação em rotunda faz-se cedendo passagem à entrada, moderando a velocidade e sinalizando sempre a saída com pisca direito.`
        : `Segundo o Código de Estrada de ${countryName}, quem já circula dentro da rotunda tem prioridade sobre quem entra, sendo ainda proibido parar, estacionar ou inverter a marcha no seu interior.`;
    case 'sinalizacao_luzes_buzina':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, a iluminação e os sinais luminosos devem garantir visibilidade sem encadear os restantes condutores.`
        : `Segundo o Código de Estrada de ${countryName}, usar máximos a encadear outros condutores é infração grave/muito grave; deve mudar para médios ao cruzar-se com outro veículo e evitar a buzina à noite nas localidades.`;
    case 'ultrapassagem_linhas':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, a ultrapassagem só é permitida pela esquerda com visibilidade total, linha descontínua e sinalização prévia com pisca.`
        : `Segundo o Código de Estrada de ${countryName}, é proibido pisar linha contínua ou ultrapassar em zonas de proibição, passadeiras, cruzamentos e locais sem visibilidade.`;
    case 'semaforos_stop':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, só pode avançar com sinal verde ou após imobilização total e verificação de segurança.`
        : `Segundo o Código de Estrada de ${countryName}, o semáforo vermelho e o sinal de paragem obrigatória exigem imobilização completa antes da linha transversal e cedência total de passagem.`;
    case 'paragem_estacionamento':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, a paragem ou estacionamento só é permitida em locais autorizados sem obstruir a circulação nem a visibilidade.`
        : `Segundo o Código de Estrada de ${countryName}, é proibido parar ou estacionar em rotundas, passadeiras, cruzamentos, faixas de rodagem ou zonas sinalizadas de proibição.`;
    case 'prioridade_cedencia':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, mesmo com prioridade deve confirmar que os outros condutores cedem passagem antes de avançar.`
        : `Segundo o Código de Estrada de ${countryName}, deve ceder passagem sempre que exista sinal de cedência, prioridade à direita em interseções sem sinalização ou veículos prioritários em marcha de urgência.`;
    case 'velocidade':
      return allowed
        ? `Segundo o Código de Estrada de ${countryName}, deve circular sempre dentro do limite legal e adequar a velocidade às condições da via e do trânsito.`
        : `Segundo o Código de Estrada de ${countryName}, exceder o limite de velocidade legal na localidade, zona escolar, obras ou fora das localidades constitui contraordenação.`;
    default:
      return `Avaliação enquadrada pelas regras gerais de circulação e condução defensiva do Código de Estrada de ${countryName}.`;
  }
}

interface DecisionBatchOptions {
  preferredBackend?: 'auto' | 'gemini-decision-1';
  layaTimeoutMs?: number;
  allowGeminiFallback?: boolean;
}

async function runDecisionBatch(
  stateText: string,
  questions: Record<string, QuestionSpec>,
  options: DecisionBatchOptions = {},
): Promise<{ answers: NormalizedAnswers; engine: DecisionBackendId; latencyMs: number }> {
  const startedAt = Date.now();
  const preferred = options.preferredBackend ?? 'auto';
  const layaUrl = preferred === 'gemini-decision-1' ? null : getConfiguredLayaUrl();

  if (layaUrl) {
    try {
      const out = await runWithLayaServer(
        layaUrl,
        stateText,
        questions,
        options.layaTimeoutMs ?? 20_000,
      );
      return { ...out, latencyMs: Date.now() - startedAt };
    } catch (err) {
      if (options.allowGeminiFallback && getDecisionsAiClient()) {
        console.warn('[DecisionEngine] Laya falhou/timeout; a alternar para gemini-decision-1.');
        const fallbackOut = await runWithGeminiDecisions(stateText, questions);
        return { ...fallbackOut, latencyMs: Date.now() - startedAt };
      }
      throw err;
    }
  }

  const out = await runWithGeminiDecisions(stateText, questions);
  return { ...out, latencyMs: Date.now() - startedAt };
}

export async function evaluateLiveDriving(
  input: LiveDrivingInput,
  options?: { preferredBackend?: 'auto' | 'gemini-decision-1' },
): Promise<LiveDrivingDecision> {
  const flags: string[] = [];
  if (input.isSpeeding) flags.push('EXCESSO DE VELOCIDADE');
  if (input.isOffRoad) flags.push('FORA DA FAIXA');
  if (input.isReversing) flags.push('MARCHA-ATRÁS');
  if (input.mandatoryLightsActive && input.headlightMode === 'off') {
    flags.push('LUZES OBRIGATÓRIAS DESLIGADAS');
  }
  if (input.noOvertakeActive) flags.push('ULTRAPASSAGEM PROIBIDA');
  if (input.upcomingSignLabel && input.upcomingSignDistanceM !== null) {
    flags.push(`Sinal à frente: ${input.upcomingSignLabel} a ${Math.round(input.upcomingSignDistanceM)}m`);
  }
  if (input.upcomingLightState && input.upcomingLightDistanceM !== null) {
    flags.push(`Semáforo ${input.upcomingLightState} a ${Math.round(input.upcomingLightDistanceM)}m`);
  }
  const recent = input.recentEvents.slice(0, 2).map((e) => e.title).join('; ');

  const stateText =
    `Condução (${input.countryName}, ${input.zoneName}): ${input.speedKmh} km/h (limite ${input.activeSpeedLimit} km/h), ` +
    `nota ${input.score}/100, luzes ${input.headlightMode}, pisca ${input.blinkerLeft ? 'esq' : input.blinkerRight ? 'dir' : 'off'}. ` +
    (flags.length > 0 ? `Alertas: ${flags.join(', ')}. ` : 'Sem alertas ativos. ') +
    (recent ? `Eventos recentes: ${recent}.` : '');

  const { answers, engine, latencyMs } = await runDecisionBatch(
    stateText,
    {
    immediate_hazard: {
      type: 'noul',
      instructions: 'Há perigo imediato ou infração ativa no trânsito?',
      criteria: {
        true_description: 'Excesso de velocidade, fora da via, sem luzes obrigatórias ou risco imediato',
        false_description: 'Velocidade legal, faixa correta e condução segura',
      },
    },
    coaching_focus: {
      type: 'choice',
      instructions: 'Qual foco de instrução é necessário agora?',
      criteria: {
        balanced: 'Condução conforme sem correção necessária',
        defensive_anticipation: 'Antecipar sinal ou perigo à frente',
        lane_discipline: 'Fora da faixa ou linha contínua',
        lighting_visibility: 'Ligar luzes médias ou evitar encandeamento',
        priority_yield: 'STOP, semáforo vermelho, passadeira ou cedência',
        signaling_blinkers: 'Usar piscas nas manobras',
        speed_control: 'Reduzir excesso de velocidade',
      },
    },
    defensive_driving_score: {
      type: 'score',
      instructions: 'Classifique a segurança da condução atual.',
      criteria: [
        'Risco Elevado',
        'Atenção Necessária',
        'Condução Regular',
        'Condução Segura',
        'Condução Exemplar',
      ],
    },
    intervention_urgency: {
      type: 'choice',
      instructions: 'Urgência da intervenção do instrutor?',
      criteria: {
        calm_guide: 'Lembrete calmo preventivo',
        firm_warning: 'Aviso firme por infração',
        silent: 'Não interromper o aluno',
        urgent_alert: 'Alerta imediato de segurança',
      },
    },
  },
    {
      preferredBackend: options?.preferredBackend ?? 'auto',
      layaTimeoutMs: 15_000,
      allowGeminiFallback: true,
    },
  );

  return {
    engine,
    latencyMs,
    immediateHazard: answers.immediate_hazard as NoulDecision,
    coachingFocus: answers.coaching_focus as LiveDrivingDecision['coachingFocus'],
    defensiveScore: answers.defensive_driving_score as ScoreDecision,
    urgency: answers.intervention_urgency as LiveDrivingDecision['urgency'],
  };
}

export async function evaluateIncidentReview(
  input: IncidentReviewInput,
): Promise<IncidentReviewDecision> {
  const stateText =
    `Ocorrência de trânsito (${input.countryName}, ${input.zoneName}): ${input.eventTitle}. ` +
    `Detalhe: ${input.eventDetail}. Gravidade registada: ${input.severity}. ` +
    `Velocidade: ${input.speedKmh}/${input.activeSpeedLimit} km/h.`;

  const { answers, engine, latencyMs } = await runDecisionBatch(stateText, {
    driver_culpable: {
      type: 'noul',
      instructions: 'O condutor aluno teve culpa nesta ocorrência?',
      criteria: {
        true_description: 'O aluno infringiu o Código de Estrada ou causou o acidente',
        false_description: 'Outro veículo causou a colisão ou o aluno cumpriu a lei',
      },
    },
    incident_gravity: {
      type: 'score',
      instructions: 'Gravidade legal da ocorrência.',
      criteria: [
        'Sem culpa do condutor',
        'Falta Leve ou Média',
        'Contraordenação Grave',
        'Contraordenação Muito Grave',
      ],
    },
    pedagogical_action: {
      type: 'choice',
      instructions: 'Que regra o instrutor deve reforçar após este evento?',
      criteria: {
        explain_lighting_horn: 'Luzes médias, máximos ou buzina',
        explain_mandatory_stop: 'Paragem obrigatória no STOP ou vermelho',
        explain_priority_rule: 'Cedência de passagem, rotundas ou passadeiras',
        explain_signaling_lane: 'Piscas, faixa direita ou ultrapassagem',
        explain_speed_distance: 'Limites de velocidade e distância de segurança',
        reassure_no_fault: 'Tranquilizar o aluno porque não teve culpa',
      },
    },
  });

  return {
    engine,
    latencyMs,
    driverCulpable: answers.driver_culpable as NoulDecision,
    incidentGravity: answers.incident_gravity as ScoreDecision,
    pedagogicalAction: answers.pedagogical_action as IncidentReviewDecision['pedagogicalAction'],
  };
}

export async function evaluateExamAnalysis(
  input: ExamAnalysisInput,
): Promise<ExamAnalysisDecision> {
  const eventSummary = input.events
    .slice(0, 12)
    .map((e) => `${e.severity}: ${e.title}`)
    .join('; ');

  const stateText =
    `Relatório final (${input.countryName}, ${input.routeName}): nota ${input.score}/100, ` +
    `${input.passed ? 'APROVADO' : 'REPROVADO'}, ${input.distanceM}m em ${input.elapsedSec}s. ` +
    `Cumprimentos: ${input.counts.compliant}, Leves: ${input.counts.minor}, Médias: ${input.counts.medium}, ` +
    `Graves: ${input.counts.grave}, Muito Graves: ${input.counts.veryGrave}. ` +
    (eventSummary ? `Ocorrências: ${eventSummary}.` : 'Sem infrações.');

  const competenceScale = [
    'Crítico',
    'Insuficiente',
    'Satisfatório',
    'Bom',
    'Exemplar',
  ];

  const { answers, engine, latencyMs } = await runDecisionBatch(stateText, {
    exam_readiness: {
      type: 'noul',
      instructions: 'O aluno está pronto para passar no exame prático oficial?',
      criteria: {
        true_description: 'Aprovado com boa nota e sem contraordenações graves',
        false_description: 'Reprovado ou com infrações graves que exigem mais treino',
      },
    },
    speed_discipline: {
      type: 'score',
      instructions: 'Controlo dos limites de velocidade.',
      criteria: competenceScale,
    },
    priority_pedestrians: {
      type: 'score',
      instructions: 'Respeito por STOP, semáforos, passadeiras e prioridade.',
      criteria: competenceScale,
    },
    signaling_lanes: {
      type: 'score',
      instructions: 'Uso de piscas, faixa direita e ultrapassagens.',
      criteria: competenceScale,
    },
    defensive_safety: {
      type: 'score',
      instructions: 'Condução defensiva geral, luzes e segurança.',
      criteria: competenceScale,
    },
    primary_training_focus: {
      type: 'choice',
      instructions: 'Principal prioridade de treino para a próxima aula?',
      criteria: {
        lane_and_overtaking: 'Faixa direita, linhas contínuas e ultrapassagem',
        pedestrians_and_priority: 'Passadeiras de peões e cedência de passagem',
        ready_for_real_exam: 'Pronto para o exame prático real',
        roundabouts_and_signaling: 'Rotundas e sinalização com piscas',
        speed_moderation: 'Respeitar limites de velocidade',
        stop_and_red_lights: 'Paragem no STOP e semáforos vermelhos',
      },
    },
  });

  return {
    engine,
    latencyMs,
    examReadiness: answers.exam_readiness as NoulDecision,
    speedDiscipline: answers.speed_discipline as ScoreDecision,
    priorityPedestrians: answers.priority_pedestrians as ScoreDecision,
    signalingLanes: answers.signaling_lanes as ScoreDecision,
    defensiveSafety: answers.defensive_safety as ScoreDecision,
    primaryTrainingFocus: answers.primary_training_focus as ExamAnalysisDecision['primaryTrainingFocus'],
  };
}

export async function evaluateRuleCheck(
  input: RuleCheckInput,
): Promise<RuleCheckDecision> {
  const cacheKey = `${input.countryName.toLowerCase()}|${input.question.toLowerCase().trim()}`;
  const cached = getRuleCache(cacheKey);
  if (cached) {
    return { ...cached, latencyMs: 1 };
  }

  const startedAt = Date.now();
  const focusedRules = selectFocusedTrafficContext(input);
  const stateText =
    `${focusedRules}\n` +
    `Ação do condutor a avaliar: ${input.question}`;

  const questions: Record<string, QuestionSpec> = {
    maneuver_verdict: {
      type: 'choice',
      instructions: 'Segundo a regra oficial acima, esta ação do condutor é permitida ou proibida?',
      criteria: {
        permitido: 'Ação legal, segura e autorizada pelo Código de Estrada',
        proibido: 'Ação ilegal, proibida, perigosa ou que constitui infração',
      },
    },
    legal_risk_level: {
      type: 'score',
      instructions: 'Nível de gravidade legal da ação avaliada.',
      criteria: [
        'Manobra Conforme',
        'Falta Leve ou Média',
        'Contraordenação Grave',
        'Contraordenação Muito Grave',
      ],
    },
    rule_category: {
      type: 'choice',
      instructions: 'Categoria do Código de Estrada desta pergunta.',
      criteria: {
        outro: 'Regra geral de circulação',
        paragem_estacionamento: 'Paragem ou estacionamento',
        peoes_passadeira: 'Passadeiras e peões',
        prioridade_cedencia: 'Prioridade e cedência de passagem',
        rotundas: 'Circulação em rotundas',
        semaforos_stop: 'Semáforos e sinal STOP',
        sinalizacao_luzes_buzina: 'Luzes, piscas e buzina',
        ultrapassagem_linhas: 'Ultrapassagem e linhas contínuas',
        velocidade: 'Limites de velocidade',
      },
    },
  };

  const buildRuleResult = (
    answers: NormalizedAnswers,
    engine: DecisionBackendId,
    doubleChecked: boolean,
  ): RuleCheckDecision => {
    const verdict = answers.maneuver_verdict as ChoiceDecision<'permitido' | 'proibido'>;
    const pAllowRaw =
      typeof verdict.probabilities?.permitido === 'number'
        ? verdict.probabilities.permitido
        : verdict.choice === 'permitido'
          ? verdict.confidence
          : 1 - verdict.confidence;
    const allowedProb = clampProb(pAllowRaw);
    const yes = verdict.choice === 'permitido';
    const maneuverAllowed: NoulDecision = {
      probability: allowedProb,
      confidence: Math.max(allowedProb, 1 - allowedProb),
      yes,
    };
    const legalRisk = answers.legal_risk_level as ScoreDecision;
    const ruleCategory = answers.rule_category as RuleCheckDecision['ruleCategory'];

    return {
      engine,
      latencyMs: Date.now() - startedAt,
      doubleChecked,
      legalBasis: getDeterministicLegalBasis(ruleCategory.choice, yes, input.countryName),
      maneuverAllowed,
      legalRisk,
      ruleCategory,
    };
  };

  const primary = await runDecisionBatch(stateText, questions);
  let result = buildRuleResult(primary.answers, primary.engine, false);

  // Strict Pedagogical Safety Gate:
  // If Laya (System 1 on CPU) has low confidence OR contradicts itself between verdict and legal risk,
  // escalate automatically to high-precision System-1 cross-verification so we NEVER teach a wrong rule!
  const hasContradiction =
    (result.maneuverAllowed.yes && result.legalRisk.score >= 1.5) ||
    (!result.maneuverAllowed.yes && result.legalRisk.score < 0.6);
  const needsVerification =
    primary.engine === 'laya' &&
    (result.maneuverAllowed.confidence < 0.88 ||
      result.ruleCategory.confidence < 0.55 ||
      hasContradiction);

  if (needsVerification && getDecisionsAiClient()) {
    try {
      const verified = await runWithGeminiDecisions(stateText, questions);
      result = buildRuleResult(verified.answers, 'laya-verified', true);
    } catch {
      // Keep Laya's result if secondary verification is temporarily unavailable
    }
  }

  setRuleCache(cacheKey, result);
  return result;
}

/**
 * Performs a safe server-side diagnostic ping against the configured Laya server
 * (`LAYA_API_URL` + `LAYA_API_KEY` from process.env only — never accepts client URLs/keys).
 */
export async function pingLayaServer(): Promise<LayaPingResult> {
  const startedAt = Date.now();
  const layaBaseUrl = getConfiguredLayaUrl();
  const layaApiKey = process.env.LAYA_API_KEY?.trim() || '';
  const hasApiKey = Boolean(layaApiKey);
  const fallbackReady = Boolean(getDecisionsAiClient());

  if (!layaBaseUrl) {
    return {
      ok: false,
      configured: false,
      hasApiKey,
      healthStatus: null,
      authStatus: null,
      unauthBlocked: null,
      latencyMs: Date.now() - startedAt,
      fallbackReady,
      message: 'Servidor Laya não configurado (LAYA_API_URL em falta ou inválido).',
      detail: fallbackReady
        ? 'Adicione LAYA_API_URL e LAYA_API_KEY nas variáveis de ambiente do servidor. Até lá, o fallback gratuito gemini-decision-1 mantém o simulador funcional.'
        : 'Configure LAYA_API_URL (URL HTTPS do seu Coolify) e LAYA_API_KEY nas variáveis de ambiente do servidor.',
    };
  }

  const rootUrl = layaBaseUrl.replace(/\/v1\/systemone$/, '');
  const endpoint = `${rootUrl}/v1/systemone`;

  // 1. Check /health reachability
  let healthStatus: number | null = null;
  try {
    const hRes = await fetch(`${rootUrl}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    healthStatus = hRes.status;
  } catch {
    healthStatus = null;
  }

  const probePayload = JSON.stringify({
    state: 'ping',
    questions: {
      ok: {
        type: 'noul',
        instructions: 'OK?',
      },
    },
    model: 'auto',
  });

  // 2. Check unauthenticated access is blocked (401/403)
  let unauthBlocked: boolean | null = null;
  try {
    const unauthRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: probePayload,
      signal: AbortSignal.timeout(8000),
    });
    unauthBlocked = unauthRes.status === 401 || unauthRes.status === 403;
  } catch {
    unauthBlocked = null;
  }

  // 3. Authenticated ping against /v1/systemone
  const authHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (hasApiKey) {
    authHeaders.Authorization = `Bearer ${layaApiKey}`;
  }

  let authStatus: number | null = null;
  try {
    const authRes = await fetch(endpoint, {
      method: 'POST',
      headers: authHeaders,
      body: probePayload,
      signal: AbortSignal.timeout(12000),
    });
    authStatus = authRes.status;
  } catch (err) {
    const timedOut = (err as Error)?.name === 'TimeoutError';
    return {
      ok: false,
      configured: true,
      hasApiKey,
      healthStatus,
      authStatus: null,
      unauthBlocked,
      latencyMs: Date.now() - startedAt,
      fallbackReady,
      message: timedOut
        ? 'Tempo limite excedido ao contactar o servidor Laya no Coolify.'
        : 'Não foi possível ligar ao servidor Laya no Coolify.',
      detail:
        'Verifique no Coolify se o serviço laya-serve está Running/Healthy, se o domínio HTTPS aponta para a porta 8000 e se a firewall permite ligações HTTPS.',
    };
  }

  const latencyMs = Date.now() - startedAt;

  if (authStatus === 200) {
    if (unauthBlocked === false) {
      return {
        ok: true,
        configured: true,
        hasApiKey,
        healthStatus,
        authStatus,
        unauthBlocked,
        latencyMs,
        fallbackReady,
        message: 'Servidor Laya operacional, mas aceitou pedidos sem autenticação.',
        detail:
          'Defina LAYA_API_KEY no contentor laya-serve no Coolify e reinicie o serviço para bloquear acessos sem chave.',
      };
    }
    return {
      ok: true,
      configured: true,
      hasApiKey,
      healthStatus,
      authStatus,
      unauthBlocked,
      latencyMs,
      fallbackReady,
      message: 'Ligação ao servidor Laya confirmada com sucesso e protegida por chave.',
      detail: fallbackReady
        ? 'O endpoint /v1/systemone respondeu HTTP 200 com as credenciais atuais e bloqueou pedidos sem chave. Fallback gemini-decision-1 também está pronto.'
        : 'O endpoint /v1/systemone respondeu HTTP 200 com as credenciais atuais.',
    };
  }

  if (authStatus === 401 || authStatus === 403) {
    return {
      ok: false,
      configured: true,
      hasApiKey,
      healthStatus,
      authStatus,
      unauthBlocked,
      latencyMs,
      fallbackReady,
      message: `Falha de autenticação no servidor Laya (HTTP ${authStatus}).`,
      detail: hasApiKey
        ? 'Verifique se o valor de LAYA_API_KEY configurado aqui coincide exatamente (sem espaços extras) com o LAYA_API_KEY definido no Coolify.'
        : 'O servidor Laya exige autenticação, mas LAYA_API_KEY não está definido neste servidor.',
    };
  }

  if (authStatus === 404) {
    return {
      ok: false,
      configured: true,
      hasApiKey,
      healthStatus,
      authStatus,
      unauthBlocked,
      latencyMs,
      fallbackReady,
      message: 'Endpoint /v1/systemone não encontrado no servidor Laya (HTTP 404).',
      detail:
        'Confirme que LAYA_API_URL aponta para a raiz do domínio do serviço laya-serve no Coolify (porta 8000) sem caminhos incorretos.',
    };
  }

  return {
    ok: false,
    configured: true,
    hasApiKey,
    healthStatus,
    authStatus,
    unauthBlocked,
    latencyMs,
    fallbackReady,
    message: `Servidor Laya devolveu erro inesperado (HTTP ${authStatus}).`,
    detail:
      'Consulte os Runtime Logs do contentor laya-serve no Coolify para verificar memória RAM, arranque do modelo ou proxy HTTPS.',
  };
}
