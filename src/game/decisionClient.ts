import type {
  CountryCodeConfig,
  HudSnapshot,
  RuleEvent,
  SignType,
} from './types';
import type { InstructorMood } from './instructor';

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

export interface LiveDecisionRequestOptions {
  preferredBackend?: 'auto' | 'gemini-decision-1';
  timeoutMs?: number;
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

async function postDecision<T>(
  endpoint: string,
  payload: unknown,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<T> {
  const localController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => localController.abort();
  if (signal) {
    if (signal.aborted) {
      localController.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    typeof timeoutMs === 'number' && timeoutMs > 0
      ? window.setTimeout(() => {
          timedOut = true;
          localController.abort();
        }, timeoutMs)
      : null;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: localController.signal,
    });

    if (res.status !== 200) {
      let msg = `Falha na avaliação em tempo real (HTTP ${res.status}).`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) msg = errBody.error;
      } catch {
        // Keep default Portuguese message
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (timedOut) {
      throw new Error('Tempo limite de 15 segundos excedido ao consultar o servidor Laya.');
    }
    throw err;
  } finally {
    if (timer !== null) window.clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }
}

export async function requestLiveDrivingDecision(
  hud: HudSnapshot,
  country: CountryCodeConfig,
  signal?: AbortSignal,
  options: LiveDecisionRequestOptions = {},
): Promise<LiveDrivingDecision> {
  return postDecision<LiveDrivingDecision>(
    '/api/decisions/live-driving',
    {
      countryName: country.name,
      sessionMode: hud.sessionMode,
      roadContext: hud.roadContext,
      zoneName: hud.zoneName,
      speedKmh: Math.round(hud.speedKmh),
      activeSpeedLimit: hud.activeSpeedLimit,
      isSpeeding: hud.isSpeeding,
      isOffRoad: hud.isOffRoad,
      isReversing: hud.isReversing,
      activeManeuver: hud.activeManeuver,
      blinkerLeft: hud.blinkerLeft,
      blinkerRight: hud.blinkerRight,
      headlightMode: hud.headlightMode,
      mandatoryLightsActive: hud.mandatoryLightsActive,
      noOvertakeActive: hud.noOvertakeActive,
      noHornActive: hud.noHornActive,
      nearSlowVehicleAhead: hud.nearSlowVehicleAhead,
      upcomingSignLabel: hud.upcomingSign?.label ?? null,
      upcomingSignDistanceM: hud.upcomingSign?.distanceM ?? null,
      upcomingLightState: hud.upcomingLight?.state ?? null,
      upcomingLightDistanceM: hud.upcomingLight?.distanceM ?? null,
      score: hud.score,
      recentEvents: hud.events.slice(0, 4).map((e) => ({
        title: e.title,
        severity: e.severity,
      })),
      preferredBackend: options.preferredBackend ?? 'auto',
    },
    signal,
    options.timeoutMs ?? 15_000,
  );
}

export async function requestIncidentReview(
  event: RuleEvent,
  hud: HudSnapshot,
  country: CountryCodeConfig,
  signal?: AbortSignal,
): Promise<IncidentReviewDecision> {
  return postDecision<IncidentReviewDecision>(
    '/api/decisions/incident-review',
    {
      countryName: country.name,
      eventTitle: event.title,
      eventDetail: event.detail,
      severity: event.severity,
      speedKmh: Math.round(hud.speedKmh),
      activeSpeedLimit: hud.activeSpeedLimit,
      zoneName: hud.zoneName,
      activeManeuver: hud.activeManeuver,
      blinkerLeft: hud.blinkerLeft,
      blinkerRight: hud.blinkerRight,
    },
    signal,
  );
}

export async function requestExamAnalysis(
  hud: HudSnapshot,
  routeName: string,
  country: CountryCodeConfig,
  signal?: AbortSignal,
): Promise<ExamAnalysisDecision> {
  return postDecision<ExamAnalysisDecision>(
    '/api/decisions/exam-analysis',
    {
      countryName: country.name,
      routeName,
      sessionMode: hud.sessionMode,
      score: hud.score,
      passed: hud.passed,
      distanceM: Math.round(hud.distanceM),
      elapsedSec: Math.round(hud.elapsedSec),
      counts: hud.counts,
      events: hud.events.slice(0, 35).map((e) => ({
        distanceM: e.distanceM,
        severity: e.severity,
        title: e.title,
        detail: e.detail,
      })),
    },
    signal,
  );
}

export async function requestRuleCheck(
  question: string,
  country: CountryCodeConfig,
  signal?: AbortSignal,
): Promise<RuleCheckDecision> {
  const sp = country.speeds;
  const r = country.rules;
  return postDecision<RuleCheckDecision>(
    '/api/decisions/rule-check',
    {
      countryName: country.name,
      question,
      speedsSummary: `Dentro da localidade ${sp.urbanDL} km/h, fora da localidade ${sp.ruralFL} km/h, via rápida ${sp.vram} km/h, autoestrada ${sp.highwayAE} km/h (mín. ${sp.highwayMin}), zona escolar ${sp.schoolZone} km/h, obras ${sp.roadworks} km/h, rotunda máx. ${sp.roundaboutMax} km/h.`,
      rulesSummary: `Prioridade à direita sem sinalização (${r.priorityRightUnsignalized ? 'sim' : 'não'}), ceder a quem circula na rotunda, proibido parar em rotundas, proibido ultrapassar em passadeiras e cruzamentos, médios obrigatórios ao anoitecer, máximos a encadear é muito grave, buzina proibida à noite nas localidades e em zonas silenciosas.`,
    },
    signal,
  );
}

export async function requestLayaPing(signal?: AbortSignal): Promise<LayaPingResult> {
  return postDecision<LayaPingResult>('/api/decisions/laya-ping', {}, signal, 20_000);
}

/**
 * Translates a calibrated System-1 live driving decision into a concise, natural Portuguese
 * Traffic Code coaching instruction (ZERO sign codes!).
 */
export function buildLiveDecisionCoaching(
  decision: LiveDrivingDecision,
  hud: HudSnapshot,
): { text: string; actionHint: string; mood: InstructorMood; signType?: SignType; urgent: boolean } | null {
  const urgency = decision.urgency.choice;
  const focus = decision.coachingFocus.choice;

  if (urgency === 'silent' || focus === 'balanced') {
    return null;
  }
  if (decision.coachingFocus.confidence < 0.62 && decision.immediateHazard.probability < 0.72) {
    return null;
  }

  const urgent = urgency === 'urgent_alert' || decision.immediateHazard.probability >= 0.84;
  const mood: InstructorMood = urgent
    ? 'urgent'
    : urgency === 'firm_warning'
      ? 'warning'
      : 'guide';

  switch (focus) {
    case 'speed_control':
      return {
        text: `Modera a velocidade para respeitar o limite de ${hud.activeSpeedLimit} quilómetros por hora, porque o Código de Estrada exige poder parar no espaço livre e visível à tua frente.`,
        actionHint: `Controlo de velocidade · Máx. ${hud.activeSpeedLimit} km/h`,
        mood,
        urgent,
      };
    case 'priority_yield':
      return {
        text: 'Antecipa já a cedência de passagem na aproximação à frente, porque o Código de Estrada obriga a abrandar antes das interseções, rotundas e passadeiras.',
        actionHint: 'Antecipar cedência de passagem',
        mood,
        signType: 'YIELD',
        urgent,
      };
    case 'lane_discipline':
      return {
        text: 'Corrige a trajetória para o centro da faixa direita sem pisar linhas contínuas, porque o Código de Estrada impõe circular sempre pelo lado direito da via.',
        actionHint: 'Manter posição na faixa direita',
        mood,
        signType: 'NO_OVERTAKE',
        urgent,
      };
    case 'signaling_blinkers':
      return {
        text: 'Sinaliza com antecedência todas as mudanças de via ou direção usando os piscas, porque o Código de Estrada obriga a avisar previamente os outros condutores.',
        actionHint: 'Sinalizar manobras com pisca (Q / E)',
        mood,
        urgent,
      };
    case 'lighting_visibility':
      return {
        text: 'Verifica a iluminação e usa os médios na tecla L, porque o Código de Estrada exige luzes de cruzamento adequadas para ver e ser visto sem encadear.',
        actionHint: 'Verificar luzes de cruzamento (Tecla L)',
        mood,
        signType: 'MANDATORY_LIGHTS',
        urgent,
      };
    case 'defensive_anticipation':
      return {
        text: 'Mantém leitura antecipada da sinalização e distância de segurança à frente, porque o Código de Estrada exige condução defensiva para evitar perigos súbitos.',
        actionHint: 'Condução defensiva · Leitura antecipada',
        mood,
        urgent: false,
      };
    default:
      return null;
  }
}

export function getTrainingFocusCopy(
  focus: ExamAnalysisDecision['primaryTrainingFocus']['choice'],
): { title: string; advice: string } {
  switch (focus) {
    case 'stop_and_red_lights':
      return {
        title: 'Paragem Obrigatória e Semáforos',
        advice:
          'Treine a travagem progressiva antecipada para imobilizar totalmente antes da linha transversal nos sinais de paragem obrigatória e semáforos vermelhos.',
      };
    case 'pedestrians_and_priority':
      return {
        title: 'Prioridade em Passadeiras e Cruzamentos',
        advice:
          'Reduza com maior antecedência nas aproximações a passadeiras e entroncamentos à direita, garantindo cedência absoluta a peões e veículos prioritários.',
      };
    case 'speed_moderation':
      return {
        title: 'Gestão e Moderação de Velocidade',
        advice:
          'Antecipe as transições entre zonas urbanas, escolares, obras e fora das localidades para manter a velocidade sempre dentro do limite legal.',
      };
    case 'roundabouts_and_signaling':
      return {
        title: 'Rotundas e Sinalização com Piscas',
        advice:
          'Reforce o abrandamento antes da entrada em rotunda, a cedência a quem já circula e o acionamento atempado do pisca direito antes de sair.',
      };
    case 'lane_and_overtaking':
      return {
        title: 'Disciplina de Faixa e Ultrapassagens',
        advice:
          'Mantenha-se rigorosamente à direita nas linhas contínuas e sinalize previamente cada saída e retorno à faixa direita durante ultrapassagens.',
      };
    case 'ready_for_real_exam':
      return {
        title: 'Pronto para Condições de Exame Real',
        advice:
          'Condução consistente, defensiva e alinhada com o Código de Estrada. Experimente percursos multi-vias ou ao anoitecer para consolidar confiança.',
      };
  }
}

export function getSignTypesForRuleCategory(
  category: RuleCheckDecision['ruleCategory']['choice'],
): SignType[] {
  switch (category) {
    case 'velocidade':
      return ['SPEED_30', 'SPEED_40', 'SPEED_50', 'SPEED_60', 'SPEED_80', 'SPEED_90', 'SPEED_100'];
    case 'prioridade_cedencia':
      return ['YIELD', 'PRIORITY_ROAD', 'CROSSROAD', 'T_JUNCTION_RIGHT', 'T_JUNCTION_LEFT'];
    case 'peoes_passadeira':
      return ['PEDESTRIAN_CROSSING', 'SCHOOL_ZONE'];
    case 'rotundas':
      return ['ROUNDABOUT', 'ROUNDABOUT_AHEAD', 'YIELD'];
    case 'ultrapassagem_linhas':
      return ['NO_OVERTAKE', 'END_NO_OVERTAKE'];
    case 'sinalizacao_luzes_buzina':
      return ['MANDATORY_LIGHTS', 'NO_HORN'];
    case 'paragem_estacionamento':
      return ['NO_STOP_PARK', 'PARKING_END'];
    case 'semaforos_stop':
      return ['STOP', 'CROSSROAD'];
    default:
      return ['STOP', 'YIELD', 'PEDESTRIAN_CROSSING', 'ROUNDABOUT'];
  }
}

export function getRuleCategoryLabel(
  category: RuleCheckDecision['ruleCategory']['choice'],
): string {
  switch (category) {
    case 'velocidade':
      return 'Limites de Velocidade';
    case 'prioridade_cedencia':
      return 'Prioridade e Cedência de Passagem';
    case 'peoes_passadeira':
      return 'Peões e Zonas Escolares';
    case 'rotundas':
      return 'Circulação em Rotundas';
    case 'ultrapassagem_linhas':
      return 'Ultrapassagem e Marcas no Pavimento';
    case 'sinalizacao_luzes_buzina':
      return 'Iluminação, Piscas e Sinais Sonoros';
    case 'paragem_estacionamento':
      return 'Paragem e Estacionamento';
    case 'semaforos_stop':
      return 'Semáforos e Paragem Obrigatória';
    default:
      return 'Regras Gerais de Circulação';
  }
}
