export type SignType =
  | 'STOP'
  | 'SPEED_30'
  | 'SPEED_40'
  | 'SPEED_50'
  | 'SPEED_60'
  | 'SPEED_80'
  | 'SPEED_90'
  | 'SPEED_100'
  | 'NO_OVERTAKE'
  | 'END_NO_OVERTAKE'
  | 'PEDESTRIAN_CROSSING'
  | 'SCHOOL_ZONE'
  | 'ROADWORKS'
  | 'YIELD'
  | 'PRIORITY_ROAD'
  | 'ROUNDABOUT'
  | 'ROUNDABOUT_AHEAD'
  | 'CROSSROAD'
  | 'T_JUNCTION_RIGHT'
  | 'T_JUNCTION_LEFT'
  | 'CURVE_RIGHT'
  | 'CURVE_LEFT'
  | 'CURVE_S'
  | 'NO_HORN'
  | 'MANDATORY_LIGHTS'
  | 'NO_STOP_PARK'
  | 'PARKING_END';

export type CameraMode = 'chase' | 'aerial' | 'orbit' | 'cockpit' | 'hood';
export type MirrorHudMode = 'off' | 'all' | 'left' | 'right' | 'center';

export type TimeOfDay = 'morning' | 'golden' | 'dusk';

export type WeatherMode = 'clear' | 'rain' | 'storm';

export type WiperMode = 'off' | 'slow' | 'fast';

export type TransmissionMode = 'automatic' | 'manual';

export type HeadlightMode = 'off' | 'dipped' | 'high';

export type RouteId =
  | 'full_exam'
  | 'urban_practice'
  | 'boulevard_multilane'
  | 'highway_multilane'
  | 'open_city'
  | 'teacher_custom';

export type DrivingSessionMode = 'exam' | 'guided';

export type GamePhase = 'menu' | 'driving' | 'paused' | 'finished' | 'replay';

export type ReplayCameraPreset = 'chase' | 'aerial' | 'orbit' | 'cockpit';

export type EventSeverity = 'compliant' | 'minor' | 'medium' | 'grave' | 'very_grave';

export type TrafficLightState = 'green' | 'amber' | 'red';

export type SignCategory = 'Perigo' | 'Proibição' | 'Obrigação' | 'Informação';

export interface CountrySignRule {
  code: string;
  title: string;
  category: SignCategory;
  rule: string;
  penaltySummary: string;
}

export interface CountrySpeedLimits {
  urbanDL: number; // Dentro da Localidade (CV: 50)
  ruralFL: number; // Fora da Localidade (CV: 90)
  vram: number; // Via Reservada a Automóveis e Motociclos (CV: 100)
  highwayAE: number; // Autoestrada (CV: 120)
  highwayMin: number; // Mínimo na Autoestrada (CV: 40)
  schoolZone: number; // Zona Escolar (CV: 30)
  roadworks: number; // Obras na Via (CV: 40)
  urbanSecondary: number; // Troço condicionado (CV: 60)
  roundaboutMax: number; // Velocidade moderada em rotunda (CV: 35)
}

export interface CountryRuleSet {
  alcoholLimitBlood: number; // g/l (CV: 0.5)
  alcoholLimitBreath: number; // mg/l ar expirado (CV: 0.4)
  alcoholCrimeBlood: number; // g/l crime (CV: 1.2)
  provisionalYears: number; // Anos de carta provisória (CV: 3)
  hornForbiddenNightUrban: boolean; // Proibido buzinar à noite nas localidades (CV: true)
  hornForbiddenUrbanDayUnlessDanger: boolean; // De dia só perigo iminente (CV: true)
  dippedBeamsRequiredAtDusk: boolean; // Médios obrigatórios do anoitecer ao amanhecer (CV: true)
  highBeamsDazzleIsVeryGrave: boolean; // Encadeamento com máximos = Muito Grave (CV: true)
  noOvertakeAtCrosswalksAndJunctions: boolean; // Proibido ultrapassar em passadeiras/cruzamentos (CV: true)
  noStopInRoundabout: boolean; // Proibido parar/estacionar nas rotundas (CV: true)
  priorityRightUnsignalized: boolean; // Regra da direita em cruzamentos sem sinal (CV: true)
  yieldToRoundaboutTraffic: boolean; // Ceder passagem a quem circula na rotunda (CV: true)
  parkingMinDistCrosswalkM: number; // CV: 5m
  parkingMinDistJunctionM: number; // CV: 5m
  parkingMinDistTrafficLightM: number; // CV: 20m
  triangleMinDistM: number; // CV: 30m (visível a 100m)
  reducedVisibilityM: number; // CV: 50m
  passScore: number; // Nota mínima aprovação (70)
  penalties: {
    minor: number; // Leve (-4)
    medium: number; // Média / Grave ligeira (-8)
    grave: number; // Grave (-12)
    veryGrave: number; // Muito Grave (-18)
  };
  sanctions: {
    graveInhibition: string; // CV: 'Coima + Inibição 1 mês a 1 ano'
    veryGraveInhibition: string; // CV: 'Coima + Inibição 2 meses a 2 anos'
  };
}

export interface CountryCodeConfig {
  id: string;
  code: string; // ISO 2 letters e.g. CV, PT, BR
  name: string;
  flagColors: [string, string, string]; // 3-stripe clean geometric badge
  manualTitle: string;
  manualNotes: string;
  manualPdfUrl?: string;
  customSubmitted?: boolean;
  speechLang: string;
  drivingSide: 'right' | 'left';
  stopText: 'STOP' | 'PARE';
  localityNames: {
    start: string;
    mid: string;
    end: string;
  };
  speeds: CountrySpeedLimits;
  rules: CountryRuleSet;
  hierarchy: string[];
  signs: Record<SignType, CountrySignRule>;
}

export interface RuleEvent {
  id: string;
  timestampSec: number;
  distanceM: number;
  ruleCode: string;
  title: string;
  detail: string;
  sanctionNote?: string;
  severity: EventSeverity;
  pointsDelta: number;
  signType?: SignType;
  carX?: number;
  carZ?: number;
  carYaw?: number;
  speedKmh?: number;
  activeSpeedLimit?: number;
}

export interface ReplayAiCarFrame {
  x: number;
  z: number;
  yaw: number;
  braking: boolean;
}

export interface ReplayPedestrianFrame {
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
}

export interface ReplayFrame {
  t: number;
  x: number;
  z: number;
  yaw: number;
  speedKmh: number;
  steer: number;
  pitch: number;
  roll: number;
  braking: boolean;
  reversing: boolean;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  hazardLights: boolean;
  headlightMode: HeadlightMode;
  activeSpeedLimit: number;
  zoneName: string;
  trafficLights: TrafficLightState[];
  crosswalkPedestrians: ReplayPedestrianFrame[][];
  aiCars: ReplayAiCarFrame[];
}

export interface ReplaySnapshot {
  active: boolean;
  playing: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: 0.25 | 0.5 | 1 | 2;
  cameraPreset: ReplayCameraPreset;
  focusedErrorId: string | null;
  reachedEventId: string | null;
  reachedEventSeq: number;
  autoPauseOnErrors: boolean;
  speedKmh: number;
  activeSpeedLimit: number;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  hazardLights: boolean;
  headlightMode: HeadlightMode;
  braking: boolean;
  zoneName: string;
  hasFrames: boolean;
  frameCount: number;
}

export interface SignPlacement {
  id: string;
  type: SignType;
  z: number; // Road runs from z = 0 toward negative z (-routeLength)
  side: 'right' | 'left' | 'both';
  speedLimitKmh?: number;
  label: string;
}

export interface SpeedZone {
  startZ: number; // closer to 0 (e.g. 0)
  endZ: number; // more negative (e.g. -220)
  limitKmh: number;
  noOvertake: boolean;
  zoneName: string;
  isUrban: boolean;
  isSchoolZone?: boolean;
  isRoadworks?: boolean;
  noHornZone?: boolean;
  mandatoryLightsZone?: boolean;
  hasPriorityRoad?: boolean;
}

export type TrafficDensityLevel = 'none' | 'low' | 'medium' | 'high';

export interface StopCheckpoint {
  id: string;
  z: number; // exact stop line Z
  signZ: number;
  label: string;
  evaluated: boolean;
  stoppedDuration: number;
  hasCrossRoad: boolean;
  spawnCrossTraffic?: boolean;
}

export interface TrafficLightCheckpoint {
  id: string;
  z: number; // stop line Z
  gantryZ: number;
  cycleOffset: number;
  greenDuration: number;
  amberDuration: number;
  redDuration: number;
  triggerRedOnApproach?: boolean;
  triggeredApproach: boolean;
  state: TrafficLightState;
  stateTimer: number;
  evaluated: boolean;
  waitedCleanly: boolean;
}

export interface CrosswalkCheckpoint {
  id: string;
  z: number; // center of zebra stripes
  signZ: number;
  pedestrianActive: boolean;
  pedestrianX: number;
  pedestrianDir: 1 | -1;
  pedestrianSpeed: number;
  pedestrianWaiting: boolean;
  pedestrianCrossed: boolean;
  triggerDist: number;
  evaluated: boolean;
  yieldedCleanly: boolean;
}

export interface RoadworkZone {
  id: string;
  startZ: number;
  endZ: number;
  laneBlocked: 'right_shoulder';
  conesHit: Set<number>;
  evaluated: boolean;
}

export interface RoundaboutCheckpoint {
  id: string;
  centerZ: number;
  innerRadius: number;
  outerRadius: number;
  label: string;
  circulatingCount?: number;
  entered: boolean;
  wentRightSide: boolean;
  wentWrongWay: boolean;
  yieldedToCirculating: boolean;
  cutOffCirculating: boolean;
  signaledExit: boolean;
  speedViolated: boolean;
  stoppedIllegally: boolean;
  illegalStopTimer: number;
  evaluated: boolean;
}

export interface JunctionCheckpoint {
  id: string;
  z: number; // center Z of joining side road
  kind: 'crossroad_yield' | 't_right' | 't_left';
  label: string;
  priorityFromRight: boolean;
  spawnTraffic?: boolean;
  evaluated: boolean;
  yieldedCleanly: boolean;
  approachingCarTriggered: boolean;
}

export interface ParkingZone {
  id: string;
  label: string;
  centerZ: number;
  bayCenterX: number;
  bayLength: number;
  bayWidth: number;
  style: 'parallel_layby' | 'finish_bay';
  isFinishBay: boolean;
  entryTriggerDist: number;
}

export interface ParkingAssistSnapshot {
  zoneId: string;
  zoneLabel: string;
  isFinishBay: boolean;
  enabled: boolean;
  phase: 'approaching' | 'aligning' | 'aligned_stop' | 'parked';
  steeringAdvice: 'left' | 'right' | 'straight' | 'stop';
  instruction: string;
  alignmentPct: number; // 0..100
  lateralOffsetCm: number;
  headingErrorDeg: number;
  distanceToCenterM: number;
  checks: {
    blinkerRight: boolean;
    insideLines: boolean;
    parallelAngle: boolean;
    lowSpeedOrStopped: boolean;
  };
  holdProgress: number; // 0..1
  completed: boolean;
}

export interface RoadCurveSegment {
  id: string;
  startZ: number;
  endZ: number;
  kind: 'sweep_right' | 'sweep_left' | 'arc_right' | 'arc_left' | 's_right_left' | 's_left_right';
  amplitudeX: number;
  recommendedSpeedKmh: number;
  hasGuardrail?: boolean;
  label?: string;
}

export interface RouteDefinition {
  id: RouteId;
  name: string;
  subtitle: string;
  lanesPerDirection: 1 | 2;
  lengthM: number;
  finishZoneZ: number;
  trafficDensity?: TrafficDensityLevel;
  curves?: RoadCurveSegment[];
  zones: SpeedZone[];
  signs: SignPlacement[];
  stops: Omit<StopCheckpoint, 'evaluated' | 'stoppedDuration'>[];
  trafficLights: Omit<
    TrafficLightCheckpoint,
    'triggeredApproach' | 'state' | 'stateTimer' | 'evaluated' | 'waitedCleanly'
  >[];
  crosswalks: Omit<
    CrosswalkCheckpoint,
    'pedestrianActive' | 'pedestrianX' | 'pedestrianWaiting' | 'pedestrianCrossed' | 'evaluated' | 'yieldedCleanly'
  >[];
  roadworks: Omit<RoadworkZone, 'conesHit' | 'evaluated'>[];
  roundabouts: Omit<
    RoundaboutCheckpoint,
    | 'entered'
    | 'wentRightSide'
    | 'wentWrongWay'
    | 'yieldedToCirculating'
    | 'cutOffCirculating'
    | 'signaledExit'
    | 'speedViolated'
    | 'stoppedIllegally'
    | 'illegalStopTimer'
    | 'evaluated'
  >[];
  junctions: Omit<
    JunctionCheckpoint,
    'evaluated' | 'yieldedCleanly' | 'approachingCarTriggered'
  >[];
  parkingZones: ParkingZone[];
}

export type RoadContext =
  | 'main'
  | 'roundabout'
  | 'side_east'
  | 'side_west'
  | 'ring_east'
  | 'ring_west'
  | 'offroad';

export type ActiveManeuver =
  | 'cruising'
  | 'stop_line'
  | 'red_light'
  | 'crosswalk_yield'
  | 'roundabout'
  | 'overtaking'
  | 'parking'
  | 'turning'
  | 'offroad';

export type PoliceArrestStage =
  | 'intercept'
  | 'officer_approach'
  | 'open_door_pull_out'
  | 'escort_to_cruiser'
  | 'detain_inside'
  | 'tow_arrive'
  | 'tow_depart'
  | 'game_over';

export type PoliceFineStage =
  | 'intercept'
  | 'officer_approach'
  | 'writing_ticket'
  | 'ticket_shown'
  | 'officer_depart';

export interface PoliceFineTicket {
  id: string;
  countryCode: string;
  countryName: string;
  officerBadge: string;
  officerName: string;
  trafficOfficerName: string;
  ruleCode: string;
  infractionTitle: string;
  infractionDetail: string;
  severity: EventSeverity;
  amountFormatted: string;
  currencyCode: string;
  legalArticle: string;
  sanctionNote: string;
  pointsDeducted: number;
  stage: PoliceFineStage;
  statusText: string;
  voiceLine: string;
  roadBlocked: boolean;
  readyToDismiss: boolean;
}

export interface PoliceArrestState {
  id: string;
  countryCode: string;
  countryName: string;
  officerBadge: string;
  officerName: string;
  trafficOfficerName: string;
  ruleCode: string;
  infractionTitle: string;
  infractionDetail: string;
  severity: EventSeverity;
  fineFormatted: string;
  legalArticle: string;
  sanctionNote: string;
  stage: PoliceArrestStage;
  stageLabel: string;
  voiceLine: string;
  roadBlocked: boolean;
  towTruckActive: boolean;
  wantedStars: number;
  isGameOver: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  speedKmh: number;
  rpm: number;
  rpmRatio: number; // 0..1
  gear: string;
  transmissionMode: TransmissionMode;
  clutchLevel: number; // 0..1
  engineStalled: boolean;
  shiftHint: 'up' | 'down' | 'clutch' | null;
  weatherMode: WeatherMode;
  wiperMode: WiperMode;
  wetness: number; // 0..1
  gripFactor: number; // 0.48..1.0
  tireSlip: number; // 0..1
  throttle: number;
  brake: number;
  steeringAngle: number; // -1..1
  carX: number;
  carZ: number;
  carHeading: number;
  activeManeuver: ActiveManeuver;
  nearSlowVehicleAhead: boolean;
  distanceM: number;
  totalLengthM: number;
  score: number;
  activeSpeedLimit: number;
  isSpeeding: boolean;
  noOvertakeActive: boolean;
  noHornActive: boolean;
  mandatoryLightsActive: boolean;
  headlightMode: HeadlightMode;
  hazardLights: boolean;
  zoneName: string;
  roadContext: RoadContext;
  isOffRoad: boolean;
  countryId: string;
  countryName: string;
  upcomingSign: {
    type: SignType;
    code: string;
    label: string;
    distanceM: number;
  } | null;
  upcomingLight: {
    state: TrafficLightState;
    distanceM: number;
  } | null;
  blinkerLeft: boolean;
  blinkerRight: boolean;
  blinkerPulseOn: boolean;
  inStopZone: boolean;
  stopHoldProgress: number; // 0..1
  inRoundaboutZone: boolean;
  inFinishZone: boolean;
  parkingAssist: ParkingAssistSnapshot | null;
  policeEnabled: boolean;
  policeFine: PoliceFineTicket | null;
  policeArrest: PoliceArrestState | null;
  cameraMode: CameraMode;
  pauseFreeCamera: boolean;
  freeCamMode: 'rotate' | 'pan';
  mirrorHudMode: MirrorHudMode;
  blindSpotLeft: boolean;
  blindSpotRight: boolean;
  isReversing: boolean;
  postFineGraceActive: boolean;
  lanesPerDirection: 1 | 2;
  sessionMode: DrivingSessionMode;
  elapsedSec: number;
  counts: {
    compliant: number;
    minor: number;
    medium: number;
    grave: number;
    veryGrave: number;
  };
  latestEvent: RuleEvent | null;
  events: RuleEvent[];
  passed: boolean;
  disqualifiedReason: string | null;
  provisionalLicenseAtRisk: boolean;
}

export interface SignCatalogItem {
  type: SignType;
  code: string;
  title: string;
  category: SignCategory;
  rule: string;
  penaltySummary: string;
}
