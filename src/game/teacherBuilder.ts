import { speedToSignType } from './countries';
import type {
  CountryCodeConfig,
  ParkingZone,
  RoadCurveSegment,
  RouteDefinition,
  SignPlacement,
  SpeedZone,
  TrafficDensityLevel,
} from './types';

export type TeacherModuleKind =
  | 'roundabout'
  | 'crossroad_signal'
  | 'crossroad_stop'
  | 'crossroad_yield'
  | 't_right'
  | 't_left'
  | 'curve_right'
  | 'curve_left'
  | 'curve_s'
  | 'crosswalk'
  | 'school_zone'
  | 'roadworks'
  | 'no_overtake_lights'
  | 'parking_bay';

export type TeacherTrafficLevel = TrafficDensityLevel;
export type TeacherCameraMode = 'chase' | 'aerial' | 'orbit' | 'cockpit';
export type TeacherRoundaboutSize = 'compact' | 'standard' | 'large';
export type TeacherPedestrianSpeed = 'slow' | 'normal' | 'fast';
export type TeacherCurveSharpness = 'gentle' | 'moderate' | 'sharp';

export interface TeacherNodeConfig {
  customTitle?: string;
  customGoal?: string;
  spacingM?: number;
  speedLimitKmh?: number;
  trafficLevel?: TeacherTrafficLevel;
  recommendedCamera?: TeacherCameraMode;
  roundaboutSize?: TeacherRoundaboutSize;
  triggerRedOnApproach?: boolean;
  redDurationSec?: number;
  priorityFromRight?: boolean;
  pedestrianSpeed?: TeacherPedestrianSpeed;
  pedestrianDir?: 1 | -1;
  curveSharpness?: TeacherCurveSharpness;
  curveGuardrail?: boolean;
}

export interface ResolvedTeacherNodeConfig {
  customTitle: string;
  customGoal: string;
  spacingM: number;
  speedLimitKmh: number;
  trafficLevel: TeacherTrafficLevel;
  recommendedCamera: TeacherCameraMode;
  roundaboutSize: TeacherRoundaboutSize;
  triggerRedOnApproach: boolean;
  redDurationSec: number;
  priorityFromRight: boolean;
  pedestrianSpeed: TeacherPedestrianSpeed;
  pedestrianDir: 1 | -1;
  curveSharpness: TeacherCurveSharpness;
  curveGuardrail: boolean;
}

export interface TeacherLessonModule {
  uid: string;
  kind: TeacherModuleKind;
  config?: TeacherNodeConfig;
}

export interface TeacherLessonConfig {
  id: string;
  title: string;
  lanesPerDirection: 1 | 2;
  modules: TeacherLessonModule[];
}

export interface TeacherModuleCatalogItem {
  kind: TeacherModuleKind;
  name: string;
  shortName: string;
  category: 'Interseções' | 'Curvas e Traçado' | 'Prioridade e Peões' | 'Manobras e Zonas';
  description: string;
  teachingGoal: string;
  recommendedCamera: TeacherCameraMode;
  segmentLengthM: number;
  accentClass: string;
}

export interface BuiltTeacherStation {
  uid: string;
  kind: TeacherModuleKind;
  index: number;
  title: string;
  teachingGoal: string;
  recommendedCamera: TeacherCameraMode;
  approachZ: number;
  focusZ: number;
  distanceM: number;
  spacingM: number;
  speedLimitKmh: number;
  trafficLevel: TeacherTrafficLevel;
}

export const TEACHER_TRAFFIC_LABELS: Record<TeacherTrafficLevel, string> = {
  none: 'Sem tráfego',
  low: 'Leve',
  medium: 'Moderado',
  high: 'Intenso',
};

export const TEACHER_CAMERA_LABELS: Record<TeacherCameraMode, string> = {
  chase: 'Atrás',
  aerial: 'Aérea',
  orbit: '360°',
  cockpit: 'Interior',
};

export const TEACHER_ROUNDABOUT_SIZE_LABELS: Record<TeacherRoundaboutSize, string> = {
  compact: 'Compacta',
  standard: 'Padrão',
  large: 'Larga',
};

export const TEACHER_PED_SPEED_LABELS: Record<TeacherPedestrianSpeed, string> = {
  slow: 'Lento',
  normal: 'Normal',
  fast: 'Rápido',
};

export const TEACHER_CURVE_SHARPNESS_LABELS: Record<TeacherCurveSharpness, string> = {
  gentle: 'Suave',
  moderate: 'Moderada',
  sharp: 'Acentuada',
};

export const TEACHER_MODULE_CATALOG: TeacherModuleCatalogItem[] = [
  {
    kind: 'roundabout',
    name: 'Rotunda Completa',
    shortName: 'Rotunda',
    category: 'Interseções',
    description: 'Ilhéu central 3D com trânsito circulante, sinal de aproximação, cedência e saída.',
    teachingGoal: 'Ceder passagem a quem já circula, entrar pela direita, não parar no interior e fazer pisca direito ao sair.',
    recommendedCamera: 'aerial',
    segmentLengthM: 220,
    accentClass: 'text-sky-300',
  },
  {
    kind: 'crossroad_signal',
    name: 'Cruzamento Semaforizado',
    shortName: 'Semáforo',
    category: 'Interseções',
    description: 'Cruzamento completo com pórtico de semáforos inteligentes e linha de paragem.',
    teachingGoal: 'Antecipar mudança para amarelo/vermelho, imobilizar antes da linha e arrancar apenas no verde.',
    recommendedCamera: 'chase',
    segmentLengthM: 185,
    accentClass: 'text-emerald-300',
  },
  {
    kind: 'crossroad_stop',
    name: 'Cruzamento com STOP',
    shortName: 'Cruz. STOP',
    category: 'Interseções',
    description: 'Interseção de 4 vias com sinal de paragem obrigatória e linha transversal contínua.',
    teachingGoal: 'Imobilizar totalmente o veículo (0 km/h) antes da linha, observar esquerda e direita e avançar em segurança.',
    recommendedCamera: 'chase',
    segmentLengthM: 185,
    accentClass: 'text-rose-300',
  },
  {
    kind: 'crossroad_yield',
    name: 'Cruzamento com Cedência',
    shortName: 'Cedência',
    category: 'Interseções',
    description: 'Cruzamento com sinal de cedência de passagem e prioridade de veículos transversais.',
    teachingGoal: 'Reduzir velocidade preventivamente, verificar ambos os sentidos e ceder passagem sem obrigar travagens.',
    recommendedCamera: 'aerial',
    segmentLengthM: 185,
    accentClass: 'text-amber-300',
  },
  {
    kind: 't_right',
    name: 'Entroncamento à Direita',
    shortName: 'Entronc. Dir.',
    category: 'Interseções',
    description: 'Via lateral à direita onde se aplica a regra geral de prioridade da direita.',
    teachingGoal: 'Abrandar à aproximação, vigiar a via à direita e ceder passagem a veículos que se apresentem pela direita.',
    recommendedCamera: 'aerial',
    segmentLengthM: 175,
    accentClass: 'text-amber-200',
  },
  {
    kind: 't_left',
    name: 'Entroncamento à Esquerda',
    shortName: 'Entronc. Esq.',
    category: 'Interseções',
    description: 'Via lateral à esquerda com sinalização de perigo e controlo de trajetória.',
    teachingGoal: 'Manter a direita da faixa, vigiar veículos a entrar pela esquerda e sinalizar com antecedência qualquer mudança.',
    recommendedCamera: 'aerial',
    segmentLengthM: 175,
    accentClass: 'text-amber-200',
  },
  {
    kind: 'curve_right',
    name: 'Curva Perigosa à Direita',
    shortName: 'Curva Dir.',
    category: 'Curvas e Traçado',
    description: 'Curva suave ou acentuada à direita com sinal A1a, balizas refletoras e rails opcionais.',
    teachingGoal: 'Reduzir a velocidade antes da entrada, manter a trajetória na faixa direita e não pisar a linha central.',
    recommendedCamera: 'chase',
    segmentLengthM: 180,
    accentClass: 'text-amber-300',
  },
  {
    kind: 'curve_left',
    name: 'Curva Perigosa à Esquerda',
    shortName: 'Curva Esq.',
    category: 'Curvas e Traçado',
    description: 'Curva à esquerda com sinal A1b, placas de balizamento no exterior do ápice e proteção metálica.',
    teachingGoal: 'Abrandar preventivamente antes da curva, acompanhar o arco pela direita e nunca cortar pela contramão.',
    recommendedCamera: 'chase',
    segmentLengthM: 180,
    accentClass: 'text-amber-300',
  },
  {
    kind: 'curve_s',
    name: 'Curva e Contracurva (S)',
    shortName: 'Curva em S',
    category: 'Curvas e Traçado',
    description: 'Sucessão de curvas em sentidos opostos (sinal A1c) com dupla linha contínua e balizas.',
    teachingGoal: 'Controlar a velocidade, executar transições progressivas no volante e evitar travagens bruscas no ápice.',
    recommendedCamera: 'aerial',
    segmentLengthM: 220,
    accentClass: 'text-orange-300',
  },
  {
    kind: 'crosswalk',
    name: 'Passagem para Peões',
    shortName: 'Passadeira',
    category: 'Prioridade e Peões',
    description: 'Passadeira sinalizada com peões 3D a atravessar a faixa de rodagem.',
    teachingGoal: 'Reduzir velocidade ao ver o sinal, parar antes da passadeira e aguardar travessia completa dos peões.',
    recommendedCamera: 'chase',
    segmentLengthM: 165,
    accentClass: 'text-sky-200',
  },
  {
    kind: 'school_zone',
    name: 'Zona Escolar e Silêncio',
    shortName: 'Zona Escolar',
    category: 'Prioridade e Peões',
    description: 'Limite reduzido escolar, proibição de sinais sonoros e passadeira escolar.',
    teachingGoal: 'Respeitar limite escolar reduzido, não utilizar buzina e redobrar atenção a peões.',
    recommendedCamera: 'chase',
    segmentLengthM: 205,
    accentClass: 'text-amber-300',
  },
  {
    kind: 'roadworks',
    name: 'Obras na Via e Desvio',
    shortName: 'Obras',
    category: 'Manobras e Zonas',
    description: 'Zona de trabalhos temporários com cones 3D, estreitamento e limite de obras.',
    teachingGoal: 'Reduzir para velocidade de obras, não ultrapassar nem derrubar cones e manter trajetória estável.',
    recommendedCamera: 'chase',
    segmentLengthM: 215,
    accentClass: 'text-orange-300',
  },
  {
    kind: 'no_overtake_lights',
    name: 'Linha Contínua e Médios',
    shortName: 'Linha Contínua',
    category: 'Manobras e Zonas',
    description: 'Troço com proibição de ultrapassar e sinal de médios obrigatórios.',
    teachingGoal: 'Manter-se rigorosamente à direita sem pisar a linha contínua e ligar luzes de cruzamento (médios).',
    recommendedCamera: 'cockpit',
    segmentLengthM: 190,
    accentClass: 'text-indigo-300',
  },
  {
    kind: 'parking_bay',
    name: 'Estacionamento Paralelo',
    shortName: 'Estacionar',
    category: 'Manobras e Zonas',
    description: 'Baía lateral com linhas delimitadoras e Assistente 3D de alinhamento no chão.',
    teachingGoal: 'Ligar pisca direito, alinhar o carro paralelamente dentro das linhas e imobilizar suavemente.',
    recommendedCamera: 'orbit',
    segmentLengthM: 165,
    accentClass: 'text-emerald-300',
  },
];

export const TEACHER_MODULE_MAP: Record<TeacherModuleKind, TeacherModuleCatalogItem> =
  TEACHER_MODULE_CATALOG.reduce(
    (acc, item) => {
      acc[item.kind] = item;
      return acc;
    },
    {} as Record<TeacherModuleKind, TeacherModuleCatalogItem>,
  );

export function getDefaultSpeedForKind(
  kind: TeacherModuleKind,
  country: CountryCodeConfig,
): number {
  const sp = country.speeds;
  if (
    kind === 'roundabout' ||
    kind === 'roadworks' ||
    kind === 'curve_right' ||
    kind === 'curve_left' ||
    kind === 'curve_s'
  ) {
    return sp.roadworks;
  }
  if (kind === 'school_zone') return sp.schoolZone;
  if (kind === 'no_overtake_lights') return sp.urbanSecondary;
  return sp.urbanDL;
}

export function getDefaultNodeConfig(
  kind: TeacherModuleKind,
  country: CountryCodeConfig,
): ResolvedTeacherNodeConfig {
  const meta = TEACHER_MODULE_MAP[kind];
  return {
    customTitle: '',
    customGoal: '',
    spacingM: meta.segmentLengthM,
    speedLimitKmh: getDefaultSpeedForKind(kind, country),
    trafficLevel: 'medium',
    recommendedCamera: meta.recommendedCamera,
    roundaboutSize: 'standard',
    triggerRedOnApproach: true,
    redDurationSec: 5.5,
    priorityFromRight: kind !== 't_left',
    pedestrianSpeed: 'normal',
    pedestrianDir: -1,
    curveSharpness: 'moderate',
    curveGuardrail: true,
  };
}

export function resolveNodeConfig(
  kind: TeacherModuleKind,
  config: TeacherNodeConfig | undefined,
  country: CountryCodeConfig,
): ResolvedTeacherNodeConfig {
  const def = getDefaultNodeConfig(kind, country);
  const clampSpacing = (v: number | undefined): number =>
    v !== undefined && Number.isFinite(v) ? Math.max(140, Math.min(280, Math.round(v))) : def.spacingM;
  const clampSpeed = (v: number | undefined): number =>
    v !== undefined && Number.isFinite(v) ? Math.max(20, Math.min(80, Math.round(v / 10) * 10)) : def.speedLimitKmh;
  const clampRed = (v: number | undefined): number =>
    v !== undefined && Number.isFinite(v) ? Math.max(3, Math.min(10, Math.round(v * 2) / 2)) : def.redDurationSec;

  return {
    customTitle: config?.customTitle?.trim() ?? '',
    customGoal: config?.customGoal?.trim() ?? '',
    spacingM: clampSpacing(config?.spacingM),
    speedLimitKmh: clampSpeed(config?.speedLimitKmh),
    trafficLevel: config?.trafficLevel ?? def.trafficLevel,
    recommendedCamera: config?.recommendedCamera ?? def.recommendedCamera,
    roundaboutSize: config?.roundaboutSize ?? def.roundaboutSize,
    triggerRedOnApproach: config?.triggerRedOnApproach ?? def.triggerRedOnApproach,
    redDurationSec: clampRed(config?.redDurationSec),
    priorityFromRight: config?.priorityFromRight ?? def.priorityFromRight,
    pedestrianSpeed: config?.pedestrianSpeed ?? def.pedestrianSpeed,
    pedestrianDir: config?.pedestrianDir === 1 ? 1 : -1,
    curveSharpness: config?.curveSharpness ?? def.curveSharpness,
    curveGuardrail: config?.curveGuardrail ?? def.curveGuardrail,
  };
}

export interface TeacherLessonPreset {
  id: string;
  title: string;
  subtitle: string;
  lanesPerDirection: 1 | 2;
  kinds: TeacherModuleKind[];
}

export const TEACHER_LESSON_PRESETS: TeacherLessonPreset[] = [
  {
    id: 'preset_roundabouts',
    title: 'Aula de Rotundas e Prioridades',
    subtitle: 'Entroncamento à direita, rotunda, cedência de passagem e segunda rotunda',
    lanesPerDirection: 1,
    kinds: ['t_right', 'roundabout', 'crossroad_yield', 'roundabout'],
  },
  {
    id: 'preset_intersections',
    title: 'Aula de Cruzamentos e Semáforos',
    subtitle: 'Semáforo, cruzamento com STOP, entroncamento à esquerda e cedência',
    lanesPerDirection: 1,
    kinds: ['crossroad_signal', 'crossroad_stop', 't_left', 'crossroad_yield'],
  },
  {
    id: 'preset_city_essentials',
    title: 'Aula Prática Urbana Completa',
    subtitle: 'Estacionamento, passadeira, zona escolar, rotunda e obras na via',
    lanesPerDirection: 1,
    kinds: ['parking_bay', 'crosswalk', 'school_zone', 'roundabout', 'roadworks'],
  },
  {
    id: 'preset_multilane',
    title: 'Aula Multi-Vias (2+2 Faixas)',
    subtitle: 'Semáforo 2+2, entroncamento, linha contínua com médios e rotunda larga',
    lanesPerDirection: 2,
    kinds: ['crossroad_signal', 't_right', 'no_overtake_lights', 'roundabout'],
  },
  {
    id: 'preset_curves_control',
    title: 'Aula de Curvas e Trajetória',
    subtitle: 'Curva à direita, curva à esquerda, curva em S com balizas e rotunda final',
    lanesPerDirection: 1,
    kinds: ['curve_right', 'curve_left', 'curve_s', 'roundabout'],
  },
];

const SAVED_LESSONS_KEY = 'viareal_teacher_lessons_v1';

let uidSeq = 1;
export function makeTeacherModule(
  kind: TeacherModuleKind,
  config?: TeacherNodeConfig,
): TeacherLessonModule {
  uidSeq += 1;
  return {
    uid: `tm-${Date.now().toString(36)}-${uidSeq}`,
    kind,
    ...(config ? { config: { ...config } } : {}),
  };
}

export function createLessonFromPreset(preset: TeacherLessonPreset): TeacherLessonConfig {
  return {
    id: `lesson-${Date.now().toString(36)}`,
    title: preset.title,
    lanesPerDirection: preset.lanesPerDirection,
    modules: preset.kinds.map((k) => makeTeacherModule(k)),
  };
}

export function createDefaultTeacherLesson(): TeacherLessonConfig {
  return createLessonFromPreset(TEACHER_LESSON_PRESETS[0]);
}

export function loadSavedTeacherLessons(): TeacherLessonConfig[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TeacherLessonConfig =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.modules) &&
        item.modules.length > 0,
    );
  } catch {
    return [];
  }
}

export function saveTeacherLessonToStorage(lesson: TeacherLessonConfig): TeacherLessonConfig[] {
  const current = loadSavedTeacherLessons();
  const exists = current.some((l) => l.id === lesson.id);
  const next = exists
    ? current.map((l) => (l.id === lesson.id ? lesson : l))
    : [lesson, ...current].slice(0, 12);
  try {
    window.localStorage.setItem(SAVED_LESSONS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteTeacherLessonFromStorage(id: string): TeacherLessonConfig[] {
  const next = loadSavedTeacherLessons().filter((l) => l.id !== id);
  try {
    window.localStorage.setItem(SAVED_LESSONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function trafficLevelToWeight(level: TeacherTrafficLevel): number {
  if (level === 'none') return 0;
  if (level === 'low') return 1;
  if (level === 'medium') return 2;
  return 3;
}

function circulatingCarsForTraffic(level: TeacherTrafficLevel): number {
  if (level === 'none') return 0;
  if (level === 'low') return 1;
  if (level === 'medium') return 2;
  return 3;
}

function pedestrianSpeedMs(speed: TeacherPedestrianSpeed): number {
  if (speed === 'slow') return 1.45;
  if (speed === 'fast') return 2.8;
  return 2.05;
}

export function buildTeacherLessonRoute(
  lesson: TeacherLessonConfig,
  country: CountryCodeConfig,
): { route: RouteDefinition; stations: BuiltTeacherStation[] } {
  const sp = country.speeds;
  const dlSign = speedToSignType(sp.urbanDL);

  const safeModules =
    lesson.modules.length > 0 ? lesson.modules : [makeTeacherModule('roundabout')];

  const lanesPerDirection: 1 | 2 = lesson.lanesPerDirection === 2 ? 2 : 1;
  const sideMode: 'right' | 'both' = lanesPerDirection === 2 ? 'both' : 'right';

  const zones: SpeedZone[] = [];
  const signs: SignPlacement[] = [
    {
      id: 'tc-start-dl',
      type: dlSign,
      z: -38,
      side: sideMode,
      speedLimitKmh: sp.urbanDL,
      label: `Aula Prática · Limite ${sp.urbanDL} km/h`,
    },
  ];
  const stops: RouteDefinition['stops'] = [];
  const trafficLights: RouteDefinition['trafficLights'] = [];
  const crosswalks: RouteDefinition['crosswalks'] = [];
  const roadworks: RouteDefinition['roadworks'] = [];
  const roundabouts: RouteDefinition['roundabouts'] = [];
  const junctions: RouteDefinition['junctions'] = [];
  const parkingZones: ParkingZone[] = [];
  const curves: RoadCurveSegment[] = [];
  const stations: BuiltTeacherStation[] = [];

  // Initial urban zone from z=20 to first segment start
  let cursorZ = -85;
  zones.push({
    startZ: 20,
    endZ: cursorZ,
    limitKmh: sp.urbanDL,
    noOvertake: false,
    zoneName: `Partida · ${lesson.title}`,
    isUrban: true,
  });

  let trafficWeightSum = 0;

  safeModules.forEach((mod, idx) => {
    const meta = TEACHER_MODULE_MAP[mod.kind];
    const cfg = resolveNodeConfig(mod.kind, mod.config, country);
    trafficWeightSum += trafficLevelToWeight(cfg.trafficLevel);

    const segLen = cfg.spacingM;
    const segStartZ = cursorZ;
    const segEndZ = segStartZ - segLen;
    const num = idx + 1;
    const prefix = `tc-m${num}`;
    const focusOffset = Math.round(segLen * 0.54);
    const zoneLimit = cfg.speedLimitKmh;
    const zoneLimitSign = speedToSignType(zoneLimit);
    const defaultSpeed = getDefaultSpeedForKind(mod.kind, country);
    const stationGoal = cfg.customGoal || meta.teachingGoal;

    // If teacher customized speed limit for a standard node without its own speed sign, add one at segment entry
    const maybeAddCustomSpeedSign = (hasBuiltInSpeedSign: boolean) => {
      if (!hasBuiltInSpeedSign && zoneLimit !== defaultSpeed) {
        signs.push({
          id: `${prefix}-custom-spd`,
          type: zoneLimitSign,
          z: segStartZ - 14,
          side: sideMode,
          speedLimitKmh: zoneLimit,
          label: `Limite da Manobra ${zoneLimit} km/h`,
        });
      }
    };

    if (mod.kind === 'roundabout') {
      const centerZ = segStartZ - Math.max(92, focusOffset);
      const outerR =
        cfg.roundaboutSize === 'compact'
          ? lanesPerDirection === 2
            ? 16.0
            : 15.0
          : cfg.roundaboutSize === 'large'
            ? lanesPerDirection === 2
              ? 19.5
              : 18.5
            : lanesPerDirection === 2
              ? 17.5
              : 16.5;
      const innerR =
        cfg.roundaboutSize === 'compact'
          ? 6.0
          : cfg.roundaboutSize === 'large'
            ? 8.5
            : lanesPerDirection === 2
              ? 7.5
              : 7.0;
      const stationTitle = cfg.customTitle || `Rotunda #${num}`;

      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: true,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });

      maybeAddCustomSpeedSign(false);
      signs.push(
        {
          id: `${prefix}-rb-warn`,
          type: 'ROUNDABOUT_AHEAD',
          z: centerZ + 58,
          side: 'right',
          label: 'Aproximação de Rotunda',
        },
        {
          id: `${prefix}-rb-yield`,
          type: 'YIELD',
          z: centerZ + 25,
          side: 'right',
          label: 'Cedência de Passagem',
        },
        {
          id: `${prefix}-rb-sign`,
          type: 'ROUNDABOUT',
          z: centerZ + 22,
          side: 'right',
          label: 'Rotunda · Sentido Giratório',
        },
      );

      roundabouts.push({
        id: `${prefix}-rb`,
        centerZ,
        innerRadius: innerR,
        outerRadius: outerR,
        label: stationTitle,
        circulatingCount: circulatingCarsForTraffic(cfg.trafficLevel),
      });

      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: centerZ + 72,
        focusZ: centerZ,
        distanceM: Math.round(Math.abs(centerZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'crossroad_signal') {
      const stopLineZ = segStartZ - Math.max(82, focusOffset);
      const stationTitle = cfg.customTitle || `Cruzamento Semáforo #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-cross`,
        type: 'CROSSROAD',
        z: stopLineZ + 32,
        side: 'right',
        label: 'Cruzamento Semaforizado',
      });
      trafficLights.push({
        id: `${prefix}-tl`,
        z: stopLineZ,
        gantryZ: stopLineZ - 7,
        cycleOffset: (idx * 1.5) % 6,
        greenDuration: 8,
        amberDuration: 2.5,
        redDuration: cfg.redDurationSec,
        triggerRedOnApproach: cfg.triggerRedOnApproach,
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: stopLineZ + 66,
        focusZ: stopLineZ,
        distanceM: Math.round(Math.abs(stopLineZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'crossroad_stop') {
      const stopLineZ = segStartZ - Math.max(84, focusOffset);
      const stationTitle = cfg.customTitle || `Cruzamento ${country.stopText} #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push(
        {
          id: `${prefix}-cross`,
          type: 'CROSSROAD',
          z: stopLineZ + 36,
          side: 'right',
          label: `Cruzamento (${country.stopText} à frente)`,
        },
        {
          id: `${prefix}-stop`,
          type: 'STOP',
          z: stopLineZ + 3,
          side: 'right',
          label: `${country.stopText} Obrigatório`,
        },
      );
      stops.push({
        id: `${prefix}-st`,
        z: stopLineZ,
        signZ: stopLineZ + 3,
        label: stationTitle,
        hasCrossRoad: true,
        spawnCrossTraffic: cfg.trafficLevel !== 'none',
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: stopLineZ + 68,
        focusZ: stopLineZ,
        distanceM: Math.round(Math.abs(stopLineZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'crossroad_yield') {
      const juncZ = segStartZ - Math.max(84, focusOffset);
      const stationTitle = cfg.customTitle || `Cruzamento Cedência #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push(
        {
          id: `${prefix}-cross`,
          type: 'CROSSROAD',
          z: juncZ + 38,
          side: 'right',
          label: 'Cruzamento com Cedência',
        },
        {
          id: `${prefix}-yield`,
          type: 'YIELD',
          z: juncZ + 14,
          side: 'right',
          label: 'Cedência de Passagem',
        },
      );
      junctions.push({
        id: `${prefix}-cy`,
        z: juncZ,
        kind: 'crossroad_yield',
        label: stationTitle,
        priorityFromRight: cfg.priorityFromRight,
        spawnTraffic: cfg.trafficLevel !== 'none',
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: juncZ + 66,
        focusZ: juncZ,
        distanceM: Math.round(Math.abs(juncZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 't_right') {
      const juncZ = segStartZ - Math.max(80, focusOffset);
      const stationTitle = cfg.customTitle || `Entroncamento Direita #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-tr`,
        type: 'T_JUNCTION_RIGHT',
        z: juncZ + 32,
        side: 'right',
        label: 'Entroncamento à Direita',
      });
      junctions.push({
        id: `${prefix}-jtr`,
        z: juncZ,
        kind: 't_right',
        label: stationTitle,
        priorityFromRight: cfg.priorityFromRight,
        spawnTraffic: cfg.trafficLevel !== 'none',
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: juncZ + 62,
        focusZ: juncZ,
        distanceM: Math.round(Math.abs(juncZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 't_left') {
      const juncZ = segStartZ - Math.max(80, focusOffset);
      const stationTitle = cfg.customTitle || `Entroncamento Esquerda #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-tl`,
        type: 'T_JUNCTION_LEFT',
        z: juncZ + 32,
        side: 'right',
        label: 'Entroncamento à Esquerda',
      });
      junctions.push({
        id: `${prefix}-jtl`,
        z: juncZ,
        kind: 't_left',
        label: stationTitle,
        priorityFromRight: false,
        spawnTraffic: cfg.trafficLevel !== 'none',
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: juncZ + 62,
        focusZ: juncZ,
        distanceM: Math.round(Math.abs(juncZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'crosswalk') {
      const cwZ = segStartZ - Math.max(76, focusOffset);
      const stationTitle = cfg.customTitle || `Passadeira #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-ped`,
        type: 'PEDESTRIAN_CROSSING',
        z: cwZ + 25,
        side: sideMode,
        label: 'Passagem para Peões',
      });
      crosswalks.push({
        id: `${prefix}-cw`,
        z: cwZ,
        signZ: cwZ + 25,
        pedestrianDir: cfg.pedestrianDir,
        pedestrianSpeed: pedestrianSpeedMs(cfg.pedestrianSpeed),
        triggerDist: cfg.trafficLevel === 'none' ? 0 : 78,
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: cwZ + 60,
        focusZ: cwZ,
        distanceM: Math.round(Math.abs(cwZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'school_zone') {
      const cwZ = segStartZ - Math.max(96, focusOffset);
      const stationTitle = cfg.customTitle || `Zona Escolar #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: true,
        zoneName: `Estação ${num} · ${stationTitle} (${zoneLimit} km/h)`,
        isUrban: true,
        isSchoolZone: true,
        noHornZone: true,
      });
      signs.push(
        {
          id: `${prefix}-sch-w`,
          type: 'SCHOOL_ZONE',
          z: segStartZ - 12,
          side: 'right',
          label: 'Crianças · Zona Escolar',
        },
        {
          id: `${prefix}-sch-l`,
          type: zoneLimitSign,
          z: segStartZ - 26,
          side: sideMode,
          speedLimitKmh: zoneLimit,
          label: `Limite Escolar ${zoneLimit} km/h`,
        },
        {
          id: `${prefix}-sch-nh`,
          type: 'NO_HORN',
          z: segStartZ - 42,
          side: 'right',
          label: 'Proibido Buzinar',
        },
        {
          id: `${prefix}-sch-ped`,
          type: 'PEDESTRIAN_CROSSING',
          z: cwZ + 24,
          side: sideMode,
          label: 'Passadeira Escolar',
        },
      );
      crosswalks.push({
        id: `${prefix}-cw`,
        z: cwZ,
        signZ: cwZ + 24,
        pedestrianDir: cfg.pedestrianDir,
        pedestrianSpeed: pedestrianSpeedMs(cfg.pedestrianSpeed),
        triggerDist: cfg.trafficLevel === 'none' ? 0 : 76,
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: segStartZ + 12,
        focusZ: cwZ,
        distanceM: Math.round(Math.abs(cwZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'roadworks') {
      const rwStart = segStartZ - 52;
      const rwEnd = segEndZ + 26;
      const stationTitle = cfg.customTitle || `Obras na Via #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: true,
        zoneName: `Estação ${num} · ${stationTitle} (${zoneLimit} km/h)`,
        isUrban: false,
        isRoadworks: true,
      });
      signs.push(
        {
          id: `${prefix}-rw-w`,
          type: 'ROADWORKS',
          z: segStartZ - 14,
          side: sideMode,
          label: 'Trabalhos na Via',
        },
        {
          id: `${prefix}-rw-l`,
          type: zoneLimitSign,
          z: segStartZ - 30,
          side: sideMode,
          speedLimitKmh: zoneLimit,
          label: `Limite Obras ${zoneLimit} km/h`,
        },
      );
      roadworks.push({
        id: `${prefix}-rw`,
        startZ: rwStart,
        endZ: rwEnd,
        laneBlocked: 'right_shoulder',
      });
      const focusZ = Math.round((rwStart + rwEnd) / 2);
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: segStartZ + 12,
        focusZ,
        distanceM: Math.round(Math.abs(focusZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'no_overtake_lights') {
      const stationTitle = cfg.customTitle || `Linha Contínua & Médios #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: true,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: false,
        mandatoryLightsZone: true,
      });
      signs.push(
        {
          id: `${prefix}-no-ov`,
          type: 'NO_OVERTAKE',
          z: segStartZ - 12,
          side: 'both',
          label: 'Proibição de Ultrapassar',
        },
        {
          id: `${prefix}-sec`,
          type: zoneLimitSign,
          z: segStartZ - 26,
          side: 'right',
          speedLimitKmh: zoneLimit,
          label: `Limite ${zoneLimit} km/h`,
        },
        {
          id: `${prefix}-lights`,
          type: 'MANDATORY_LIGHTS',
          z: segStartZ - 42,
          side: 'right',
          label: 'Médios Obrigatórios',
        },
        {
          id: `${prefix}-end-ov`,
          type: 'END_NO_OVERTAKE',
          z: segEndZ + 12,
          side: 'right',
          label: 'Fim Proibição de Ultrapassar',
        },
      );
      const focusZ = segStartZ - Math.round(segLen * 0.48);
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: segStartZ + 12,
        focusZ,
        distanceM: Math.round(Math.abs(focusZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'parking_bay') {
      const bayZ = segStartZ - Math.max(76, focusOffset);
      const stationTitle = cfg.customTitle || `Estacionamento #${num}`;
      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: false,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: true,
      });
      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-pk`,
        type: 'PARKING_END',
        z: bayZ + 22,
        side: 'right',
        label: 'Zona de Estacionamento (Prática)',
      });
      parkingZones.push({
        id: `${prefix}-pz`,
        label: stationTitle,
        centerZ: bayZ,
        bayCenterX: lanesPerDirection === 2 ? 9.05 : 5.55,
        bayLength: 10.2,
        bayWidth: 3.2,
        style: 'parallel_layby',
        isFinishBay: false,
        entryTriggerDist: 46,
      });
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: bayZ + 52,
        focusZ: bayZ,
        distanceM: Math.round(Math.abs(bayZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    } else if (mod.kind === 'curve_right' || mod.kind === 'curve_left' || mod.kind === 'curve_s') {
      const curveStartZ = segStartZ - 26;
      const curveEndZ = segEndZ + 14;
      const isS = mod.kind === 'curve_s';
      const defaultTitle = isS
        ? `Curva em S #${num}`
        : mod.kind === 'curve_left'
          ? `Curva à Esquerda #${num}`
          : `Curva à Direita #${num}`;
      const stationTitle = cfg.customTitle || defaultTitle;
      const amplitudeX = isS
        ? cfg.curveSharpness === 'gentle'
          ? 11
          : cfg.curveSharpness === 'sharp'
            ? 21
            : 16
        : cfg.curveSharpness === 'gentle'
          ? 14
          : cfg.curveSharpness === 'sharp'
            ? 30
            : 22;
      const recommendedSpeedKmh = Math.max(
        25,
        cfg.curveSharpness === 'sharp'
          ? Math.min(zoneLimit, 35)
          : cfg.curveSharpness === 'moderate'
            ? Math.min(zoneLimit, 45)
            : Math.min(zoneLimit, 55),
      );
      const curveSign = isS ? 'CURVE_S' : mod.kind === 'curve_left' ? 'CURVE_LEFT' : 'CURVE_RIGHT';

      zones.push({
        startZ: segStartZ,
        endZ: segEndZ,
        limitKmh: zoneLimit,
        noOvertake: cfg.curveSharpness !== 'gentle' || isS,
        zoneName: `Estação ${num} · ${stationTitle}`,
        isUrban: false,
      });

      maybeAddCustomSpeedSign(false);
      signs.push({
        id: `${prefix}-curve-sign`,
        type: curveSign,
        z: curveStartZ + 14,
        side: sideMode,
        label: stationTitle,
      });

      curves.push({
        id: `${prefix}-curve`,
        startZ: curveStartZ,
        endZ: curveEndZ,
        kind: isS ? 's_right_left' : mod.kind === 'curve_left' ? 'sweep_left' : 'sweep_right',
        amplitudeX,
        recommendedSpeedKmh,
        hasGuardrail: cfg.curveGuardrail,
        label: stationTitle,
      });

      const focusZ = Math.round((curveStartZ + curveEndZ) / 2);
      stations.push({
        uid: mod.uid,
        kind: mod.kind,
        index: num,
        title: stationTitle,
        teachingGoal: stationGoal,
        recommendedCamera: cfg.recommendedCamera,
        approachZ: segStartZ + 14,
        focusZ,
        distanceM: Math.round(Math.abs(focusZ)),
        spacingM: segLen,
        speedLimitKmh: zoneLimit,
        trafficLevel: cfg.trafficLevel,
      });
    }

    cursorZ = segEndZ;
  });

  // Aggregate main-road traffic density from all configured nodes
  const avgWeight = trafficWeightSum / Math.max(1, safeModules.length);
  const routeTrafficDensity: TrafficDensityLevel =
    avgWeight === 0 ? 'none' : avgWeight < 1.4 ? 'low' : avgWeight < 2.4 ? 'medium' : 'high';

  // Final stretch + Finish Parking Bay
  const finishZoneZ = cursorZ - 110;
  const totalLengthM = Math.round(Math.abs(finishZoneZ) + 40);

  zones.push({
    startZ: cursorZ,
    endZ: finishZoneZ - 120,
    limitKmh: sp.urbanDL,
    noOvertake: false,
    zoneName: `${lesson.title} · Chegada`,
    isUrban: true,
  });

  signs.push(
    {
      id: 'tc-finish-dl',
      type: dlSign,
      z: cursorZ - 18,
      side: 'right',
      speedLimitKmh: sp.urbanDL,
      label: `Limite ${sp.urbanDL} km/h`,
    },
    {
      id: 'tc-finish-park',
      type: 'PARKING_END',
      z: finishZoneZ + 22,
      side: 'right',
      label: 'Estacionamento Final da Aula',
    },
  );

  parkingZones.push({
    id: 'tc-pz-finish',
    label: 'Estacionamento Final da Aula',
    centerZ: finishZoneZ,
    bayCenterX: lanesPerDirection === 2 ? 5.8 : 2.6,
    bayLength: 11.6,
    bayWidth: 3.4,
    style: 'finish_bay',
    isFinishBay: true,
    entryTriggerDist: 48,
  });

  const summaryNames = safeModules.map((m) => TEACHER_MODULE_MAP[m.kind].shortName).join(' · ');
  const route: RouteDefinition = {
    id: 'teacher_custom',
    name: `${lesson.title} · ${country.name}`,
    subtitle: `${(totalLengthM / 1000).toFixed(2)} km · ${lanesPerDirection}+${lanesPerDirection} vias · ${summaryNames}`,
    lanesPerDirection,
    lengthM: totalLengthM,
    finishZoneZ,
    trafficDensity: routeTrafficDensity,
    curves,
    zones,
    signs,
    stops,
    trafficLights,
    crosswalks,
    roadworks,
    roundabouts,
    junctions,
    parkingZones,
  };

  return { route, stations };
}
