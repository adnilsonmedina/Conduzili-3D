import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DrivingAudio } from './audio';
import {
  animateRealisticPerson,
  buildPedestrian,
  buildPlayerCar,
  buildPoliceOfficer,
  buildPolicePatrolCar,
  buildRealisticPerson,
  buildRoadSign,
  buildRoadworkBarrier,
  buildRoundaboutIsland,
  buildStreetLamp,
  buildTowTruck,
  buildTrafficCar,
  buildTrafficCone,
  buildTrafficLightGantry,
  buildUrbanBuilding,
  createBroadleafTreeGeometries,
  createGrassTuftGeometry,
  createPalmTreeGeometries,
  createRealisticMountainGeometries,
  createUrbanBuildingMaterials,
  type PedestrianRig,
  type PlayerCarRig,
  type PolicePatrolCarRig,
  type TowTruckRig,
  type TrafficCarRig,
  type TrafficLightRig,
  type TrafficVehicleVariant,
  type UrbanBuildingArchetype,
} from './models';
import { DEFAULT_COUNTRIES, speedToSignType } from './countries';
import { buildRouteForCountry } from './routes';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import { ParkingAssistant3D } from './ParkingAssistant3D';
import { CanvasFallbackRenderer } from './CanvasFallbackRenderer';
import type {
  ActiveManeuver,
  CameraMode,
  CountryCodeConfig,
  CrosswalkCheckpoint,
  DrivingSessionMode,
  EventSeverity,
  GamePhase,
  HeadlightMode,
  HudSnapshot,
  JunctionCheckpoint,
  ParkingAssistSnapshot,
  ParkingZone,
  PoliceArrestStage,
  PoliceArrestState,
  PoliceFineStage,
  PoliceFineTicket,
  ReplayCameraPreset,
  ReplayFrame,
  ReplaySnapshot,
  RoadContext,
  RoadworkZone,
  RoundaboutCheckpoint,
  RouteDefinition,
  RouteId,
  RuleEvent,
  SignType,
  StopCheckpoint,
  TimeOfDay,
  TrafficLightCheckpoint,
  TrafficLightState,
} from './types';

interface CrosswalkPedestrianActor {
  rig: PedestrianRig;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  dir: 1 | -1;
  speed: number;
  state: 'waiting' | 'crossing' | 'departing';
  walkPhase: number;
  departDirZ: 1 | -1;
  targetSidewalkX: number;
  waitsForYield: boolean;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vec2 = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const ROAD_WIDTH = 9.6;
const RIGHT_LANE_X = 2.35;
const LEFT_LANE_X = -2.35;
const SIDE_AVE_X = 64;
const SIDE_AVE_WIDTH = 9.6;

interface SideRoadCorridor {
  z: number;
  minX: number;
  maxX: number;
  halfWidth: number;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const twoPi = Math.PI * 2;
  const diff = (((target - current + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
  return current + diff * alpha;
}

interface SideStopCheckpoint {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  /** Direction of travel approaching the STOP line (+1 or -1 along axis) */
  dir: 1 | -1;
  label: string;
  evaluated: boolean;
  stoppedDuration: number;
}

interface SideSignPlacement {
  x: number;
  z: number;
  type: SignType;
  label: string;
}

interface AiCarInstance {
  rig: TrafficCarRig;
  variant: TrafficVehicleVariant;
  lane:
    | 'same'
    | 'oncoming'
    | 'cross'
    | 'roundabout'
    | 'junction_right'
    | 'junction_left'
    | 'ring_north'
    | 'ring_south';
  x: number;
  z: number;
  initialX: number;
  initialZ: number;
  laneOffsetX?: number;
  ringX?: number;
  speedMs: number;
  baseSpeedMs: number;
  headingY: number;
  crossCenterZ?: number;
  crossDir?: 1 | -1;
  rbCenterZ?: number;
  rbRadius?: number;
  rbAngle?: number;
  rbAngularSpeed?: number;
  junctionId?: string;
  junctionActive?: boolean;
  overtakenAwarded?: boolean;
  overtakenChecked?: boolean;
  collisionCooldown: number;
  stopPauseTimer?: number;
  clearedStopId?: string;
  stuckTimer?: number;
  blinker?: 'none' | 'left' | 'right' | 'hazard';
  blinkerPhaseOffset?: number;
  hornCooldown?: number;
  honkFlashTimer?: number;
  playerBlockTimer?: number;
  overtakeState?: 'none' | 'shifting_left' | 'passing' | 'shifting_right';
  overtakeTarget?: AiCarInstance | null;
  currentLaneOffset?: number;
}

interface ConeInstance {
  mesh: THREE.Group;
  x: number;
  z: number;
  hit: boolean;
  zoneId: string;
  idx: number;
}

interface SidewalkWalker {
  rig: PedestrianRig;
  x: number;
  z: number;
  minZ: number;
  maxZ: number;
  dir: 1 | -1;
  speed: number;
  walkPhase: number;
  baseY: number;
}

interface RoadCorridorAlignment {
  kind: 'main' | 'ring_east' | 'ring_west' | 'side';
  axis: 'z' | 'x';
  dir: 1 | -1;
  roadYaw: number;
  centerCoord: number;
  rightLaneCoord: number;
  leftLaneCoord: number;
}

interface DepartingCruiserState {
  active: boolean;
  x: number;
  z: number;
  yaw: number;
  speedMs: number;
  corridor: RoadCorridorAlignment;
  distanceTraveled: number;
}

interface AiTrafficPriorityDecision {
  maxSpeedMs: number;
  waitingAtSignalOrPed: boolean;
  mustYield: boolean;
  desiredBlinker: 'none' | 'left' | 'right' | 'hazard';
  urgentHornNeeded: boolean;
}

interface ActivePoliceSequence {
  kind: 'arrest' | 'fine';
  arrestStage: PoliceArrestStage;
  fineStage: PoliceFineStage;
  stageTimer: number;
  totalTimer: number;
  walkPhase: number;
  event: RuleEvent;
  fineAmountFormatted: string;
  currencyCode: string;
  legalArticle: string;
  sanctionNote: string;
  officerName: string;
  officerBadge: string;
  trafficOfficerName: string;
  voiceLine: string;
  lastSpokenKey: string;
  roadCorridor: RoadCorridorAlignment;
  cruiserStartPos: THREE.Vector3;
  cruiserTargetPos: THREE.Vector3;
  cruiserYaw: number;
  cruiserPos: THREE.Vector3;
  cruiserSpeedMs: number;
  cruiserFrontDoorSpot: THREE.Vector3;
  cruiserFrontSeatPos: THREE.Vector3;
  cruiserLeftDoorSpot: THREE.Vector3;
  cruiserLeftSeatPos: THREE.Vector3;
  cruiserRearDoorSpot: THREE.Vector3;
  cruiserRearSeatPos: THREE.Vector3;
  playerDoorSpot: THREE.Vector3;
  playerSeatPos: THREE.Vector3;
  playerExitSpot: THREE.Vector3;
  playerStartPos: THREE.Vector3;
  playerCarYawAtStop: number;
  officerPos: THREE.Vector3;
  officerYaw: number;
  trafficCopPos: THREE.Vector3;
  trafficCopPostSpot: THREE.Vector3;
  trafficCopYaw: number;
  trafficCopArrived: boolean;
  driverPos: THREE.Vector3;
  driverYaw: number;
  towStartPos: THREE.Vector3;
  towTargetPos: THREE.Vector3;
  towPos: THREE.Vector3;
  towYaw: number;
  towSpeedMs: number;
  officersBackInside: boolean;
  frontDoorSoundPlayed: boolean;
  departDoorOpenSoundPlayed: boolean;
  departDoorCloseSoundPlayed: boolean;
  playerDoorSoundPlayed: boolean;
  cuffSoundPlayed: boolean;
  rearDoorOpenSoundPlayed: boolean;
  rearDoorSlamSoundPlayed: boolean;
  hudSyncedStage: string;
}

const POLICE_OFFICERS = [
  { name: 'Agente M. Tavares', badge: 'BT-409' },
  { name: 'Subchefe R. Monteiro', badge: 'BT-218' },
  { name: 'Agente L. Fonseca', badge: 'BT-514' },
  { name: 'Agente C. Mendes', badge: 'BT-332' },
];

const SIDEWALK_JACKET_PALETTE = [
  0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed, 0x0f766e, 0xbe185d, 0x334155,
  0x0284c7, 0xca8a04, 0x4f46e5, 0x9f1239, 0x1e3a8a, 0x3f6212, 0x9a3412,
];

function computeHighwayCodeFine(
  country: CountryCodeConfig,
  event: RuleEvent
): { amountFormatted: string; currencyCode: string; legalArticle: string; sanctionNote: string } {
  const code = country.code.toUpperCase();
  const sev = event.severity;

  type CurrencyTable = {
    currency: string;
    minor: string;
    medium: string;
    grave: string;
    veryGrave: string;
    lawPrefix: string;
  };

  const tables: Record<string, CurrencyTable> = {
    CV: {
      currency: 'ECV',
      minor: '5.000 ECV',
      medium: '12.000 ECV',
      grave: '25.000 ECV',
      veryGrave: '50.000 ECV',
      lawPrefix: 'Código da Estrada de Cabo Verde',
    },
    PT: {
      currency: 'EUR',
      minor: '60 €',
      medium: '120 €',
      grave: '250 €',
      veryGrave: '500 €',
      lawPrefix: 'Código da Estrada de Portugal',
    },
    BR: {
      currency: 'BRL',
      minor: 'R$ 88,38',
      medium: 'R$ 130,16',
      grave: 'R$ 195,23',
      veryGrave: 'R$ 293,47',
      lawPrefix: 'Código de Trânsito Brasileiro (CTB)',
    },
    AO: {
      currency: 'AOA',
      minor: '15.000 Kz',
      medium: '35.000 Kz',
      grave: '75.000 Kz',
      veryGrave: '150.000 Kz',
      lawPrefix: 'Código de Estrada de Angola',
    },
    MZ: {
      currency: 'MZN',
      minor: '1.500 MZN',
      medium: '3.500 MZN',
      grave: '7.500 MZN',
      veryGrave: '15.000 MZN',
      lawPrefix: 'Código da Estrada de Moçambique',
    },
    ST: {
      currency: 'STN',
      minor: '1.000 STN',
      medium: '2.500 STN',
      grave: '5.000 STN',
      veryGrave: '10.000 STN',
      lawPrefix: 'Código da Estrada de São Tomé e Príncipe',
    },
    GW: {
      currency: 'XOF',
      minor: '25.000 XOF',
      medium: '60.000 XOF',
      grave: '125.000 XOF',
      veryGrave: '250.000 XOF',
      lawPrefix: 'Código da Estrada da Guiné-Bissau',
    },
    TL: {
      currency: 'USD',
      minor: 'US$ 35',
      medium: 'US$ 75',
      grave: 'US$ 150',
      veryGrave: 'US$ 300',
      lawPrefix: 'Código da Estrada de Timor-Leste',
    },
  };

  const t = tables[code] ?? tables.CV;
  const amountFormatted =
    sev === 'very_grave'
      ? t.veryGrave
      : sev === 'grave'
        ? t.grave
        : sev === 'medium'
          ? t.medium
          : t.minor;

  // Match realistic Highway Code article based on infraction type/ruleCode
  const rc = event.ruleCode.toUpperCase();
  const titleLower = event.title.toLowerCase();
  let article = 'Art.º 145.º (Contraordenação Rodoviária)';
  if (event.signType === 'STOP' || titleLower.includes('stop') || titleLower.includes('pare')) {
    article = 'Art.º 146.º al. n) — Desrespeito da obrigação de parar imposta por sinal STOP';
  } else if (titleLower.includes('vermelho') || titleLower.includes('semáforo')) {
    article = 'Art.º 146.º al. l) — Desrespeito da luz vermelha de regulação de trânsito';
  } else if (titleLower.includes('velocidade') || rc.includes('B13') || rc.includes('C13') || rc.includes('R-19')) {
    article = 'Art.º 27.º / Art.º 145.º al. b) — Excesso de velocidade acima do limite sinalizado';
  } else if (titleLower.includes('peão') || titleLower.includes('passadeira')) {
    article = 'Art.º 103.º / Art.º 145.º al. g) — Não cedência de passagem a peões na passadeira';
  } else if (titleLower.includes('contramão') || titleLower.includes('sentido')) {
    article = 'Art.º 146.º al. a) — Circulação em sentido oposto ao legalmente estabelecido';
  } else if (titleLower.includes('ultrapass') || titleLower.includes('linha contínua')) {
    article = 'Art.º 145.º al. f) — Ultrapassagem proibida ou transposição de linha longitudinal contínua';
  } else if (titleLower.includes('rotunda') || titleLower.includes('prioridade')) {
    article = 'Art.º 31.º / Art.º 145.º al. f) — Desrespeito da obrigação de cedência de passagem';
  } else if (titleLower.includes('colis') || titleLower.includes('embate')) {
    article = 'Art.º 18.º / Art.º 146.º — Condução perigosa com colisão e risco para terceiros';
  } else if (titleLower.includes('pisca') || titleLower.includes('sinaliz')) {
    article = 'Art.º 21.º — Falta de sinalização luminosa prévia de manobra (pisca)';
  } else if (titleLower.includes('luz') || titleLower.includes('médios') || titleLower.includes('máximos')) {
    article = 'Art.º 61.º — Utilização incorreta ou omissão obrigatória dos dispositivos de iluminação';
  } else if (titleLower.includes('buzina') || titleLower.includes('sonor')) {
    article = 'Art.º 22.º — Utilização indevida de sinais sonoros em zona proibida';
  }

  const sanctionNote =
    event.sanctionNote ??
    (sev === 'very_grave'
      ? country.rules.sanctions.veryGraveInhibition
      : sev === 'grave'
        ? country.rules.sanctions.graveInhibition
        : sev === 'medium'
          ? 'Contraordenação Média · Pagamento obrigatório de coima.'
          : 'Contraordenação Leve · Auto de advertência e coima.');

  return {
    amountFormatted,
    currencyCode: t.currency,
    legalArticle: `${t.lawPrefix} · ${article}`,
    sanctionNote,
  };
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCarScreenAnchor?: (anchor: { xPct: number; yPct: number; mode: CameraMode }) => void;
  onReplayUpdate?: (snapshot: ReplaySnapshot) => void;
}

export class TrafficWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer | null = null;
  private fallbackRenderer: CanvasFallbackRenderer | null = null;
  private activeCanvas: HTMLCanvasElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private audio: DrivingAudio;
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;

  private worldGroup = new THREE.Group();
  private playerRig: PlayerCarRig;
  private parkingAssistant: ParkingAssistant3D;
  private parkingAssistEnabled = true;
  private activeParkingAssist: ParkingAssistSnapshot | null = null;
  private parkingCompletedIds = new Set<string>();
  private parkingSignaledIds = new Set<string>();
  private parkingHoldTimers = new Map<string, number>();

  // Dynamic route, lane geometry & active CPLP country rules
  private country: CountryCodeConfig = DEFAULT_COUNTRIES[0];
  private route: RouteDefinition = buildRouteForCountry('full_exam', DEFAULT_COUNTRIES[0]);
  private customRoute: RouteDefinition | null = null;
  private routeId: RouteId = 'full_exam';
  private sessionMode: DrivingSessionMode = 'exam';
  private roadWidth = ROAD_WIDTH;
  private rightLaneX = RIGHT_LANE_X;
  private fastRightLaneX = RIGHT_LANE_X;
  private leftLaneX = LEFT_LANE_X;
  private fastLeftLaneX = LEFT_LANE_X;
  private timeOfDay: TimeOfDay = 'golden';
  private phase: GamePhase = 'menu';
  private cameraMode: CameraMode = 'chase';
  private liveOrbitAngle = 0.55;

  // Real-time cockpit mirrors & reverse backup camera render targets
  private rearviewRT: THREE.WebGLRenderTarget | null = null;
  private leftWingRT: THREE.WebGLRenderTarget | null = null;
  private rightWingRT: THREE.WebGLRenderTarget | null = null;
  private mirrorCamera = new THREE.PerspectiveCamera(44, 512 / 192, 0.25, 220);
  private wingMirrorCamera = new THREE.PerspectiveCamera(48, 256 / 160, 0.25, 175);
  private reverseCamActive = false;

  // Post-fine recovery grace period (allows safely re-entering the legal lane without immediate re-fine)
  private postFineRecoveryActive = false;
  private postFineGraceTimer = 0;

  // 3D Driving Replay Subsystem (20 Hz telemetry recorder + 3D trajectory & error pin beacons)
  private replayFrames: ReplayFrame[] = [];
  private replayRecordTimer = 0;
  private replayPlaying = false;
  private replayTimeSec = 0;
  private replayPlaybackRate: 0.25 | 0.5 | 1 | 2 = 1;
  private replayCameraPreset: ReplayCameraPreset = 'chase';
  private replayFocusedErrorId: string | null = null;
  private replayReachedEventId: string | null = null;
  private replayReachedEventSeq = 0;
  private replayAutoPauseOnErrors = true;
  private replayAutoPausedIds = new Set<string>();
  private replayOrbitAngle = 0.65;
  private replayReturnPhase: 'finished' | 'paused' = 'finished';
  private replayHudEmitTimer = 0;
  private replayActiveSpeedLimit = 50;
  private replayActiveZoneName = '';
  private replayVisualGroup = new THREE.Group();
  private replayBeaconItems: Array<{
    eventId: string;
    group: THREE.Group;
    diamond: THREE.Mesh;
    ring: THREE.Mesh;
  }> = [];
  private replaySavedLiveState: {
    carX: number;
    carZ: number;
    carYaw: number;
    speedMs: number;
    steerInput: number;
    pitchAngle: number;
    rollAngle: number;
    blinkerLeft: boolean;
    blinkerRight: boolean;
    hazardLights: boolean;
    headlightMode: HeadlightMode;
    trafficLights: TrafficLightState[];
    aiCars: Array<{ x: number; z: number; yaw: number }>;
    pedestrians: Array<Array<{ x: number; z: number; yaw: number }>>;
  } | null = null;

  private stops: StopCheckpoint[] = [];
  private trafficLights: Array<TrafficLightCheckpoint & { rig: TrafficLightRig }> = [];
  private crosswalks: Array<
    CrosswalkCheckpoint & {
      ped: PedestrianRig;
      walkPhase: number;
      pedestrians: CrosswalkPedestrianActor[];
    }
  > = [];
  private roadworks: RoadworkZone[] = [];
  private roundabouts: RoundaboutCheckpoint[] = [];
  private junctions: JunctionCheckpoint[] = [];
  private sideRoads: SideRoadCorridor[] = [];
  private sideStops: SideStopCheckpoint[] = [];
  private sideSigns: SideSignPlacement[] = [];
  private cones: ConeInstance[] = [];
  private beaconMats: THREE.MeshStandardMaterial[] = [];
  private aiCars: AiCarInstance[] = [];
  private sidewalkWalkers: SidewalkWalker[] = [];
  private buildingColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  private isCarOffRoad = false;
  private windTimeUniform = { value: 0 };
  private aiHornGlobalCooldown = 0;

  // GTA-style Police Enforcement Subsystem (Dual Officers + Roadblock + Tow Truck Impound)
  private policeModeEnabled = true;
  private policeCruiserRig!: PolicePatrolCarRig;
  private policeOfficerRig!: PedestrianRig;
  private trafficCopRig!: PedestrianRig;
  private arrestedDriverRig!: PedestrianRig;
  private towTruckRig!: TowTruckRig;
  private policeCones: THREE.Group[] = [];
  private policeSeq: ActivePoliceSequence | null = null;
  private departingCruiser: DepartingCruiserState | null = null;
  private policeCooldown = 0;
  private isMutedFlag = false;
  private skyBirds: Array<{
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    radiusX: number;
    radiusZ: number;
    speed: number;
    phase: number;
    flapSpeed: number;
  }> = [];

  // Player vehicle physics state
  private carX = RIGHT_LANE_X;
  private carZ = -6;
  private carYaw = 0; // 0 = facing -Z
  private speedMs = 0; // m/s (positive forward)
  private steerInput = 0; // smoothed -1..1
  private pitchAngle = 0;
  private rollAngle = 0;
  private wheelSpinAngle = 0;

  // Controls
  private keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
    horn: false,
  };
  private touchControls = {
    up: false,
    down: false,
    left: false,
    right: false,
  };
  private throttleLevel = 0;
  private brakeLevel = 0;

  // Blinkers, Hazard Lights (4 piscas) & Headlights (Desligado / Médios / Máximos)
  private blinkerLeft = false;
  private blinkerRight = false;
  private hazardLights = false;
  private headlightMode: HeadlightMode = 'off';
  private blinkerTimer = 0;
  private blinkerPulseOn = false;

  // Camera state
  private camPos = new THREE.Vector3(RIGHT_LANE_X, 3.8, 4.5);
  private camLook = new THREE.Vector3(RIGHT_LANE_X, 1.2, -18);
  private menuOrbitAngle = 0;

  // Evaluation & Rule Tracking state
  private score = 100;
  private elapsedSec = 0;
  private events: RuleEvent[] = [];
  private latestEvent: RuleEvent | null = null;
  private latestEventTimer = 0;
  private eventSeq = 0;
  private counts = { compliant: 0, minor: 0, medium: 0, grave: 0, veryGrave: 0 };
  private disqualifiedReason: string | null = null;
  private graveCollisions = 0;

  private lastSpeedLimit = 50;
  private speedGraceTimer = 0;
  private speedingTimer = 0;
  private speedingCooldown = 0;
  private wrongWayTimer = 0;
  private wrongWayCooldown = 0;
  private solidLineCooldown = 0;
  private shoulderCooldown = 0;
  private tailgateTimer = 0;
  private tailgateCooldown = 0;
  private noLightsTimer = 0;
  private noLightsCooldown = 0;
  private highBeamDazzleCooldown = 0;
  private hornCooldown = 0;
  private mandatoryLightsRewarded = false;

  private prevLane: 'right' | 'center' | 'left' = 'right';
  private leftLaneEnteredWithSignal = false;
  private wasOnMainCorridor = true;
  private turnEvalCooldown = 0;
  private ringWrongWayTimer = 0;
  private ringWrongWayCooldown = 0;
  private cyclistClearanceCooldown = 0;
  private schoolZoneRewarded = false;
  private schoolZoneViolated = false;
  private roadworkRewarded = false;
  private enteredFinishWithSignal = false;

  // Loop & lifecycle
  private frameId = 0;
  private lastTimeMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new DrivingAudio();

    const initW = container.clientWidth || window.innerWidth;
    const initH = container.clientHeight || window.innerHeight;

    // Acquire a single WebGL context cleanly (progressive WebGL2 -> WebGL1 fallback).
    // Never creates/loses a throwaway probe context and never calls WebGLRenderer when WebGL is disabled.
    const tryInitWebGL = (): {
      renderer: THREE.WebGLRenderer;
      canvas: HTMLCanvasElement;
      isSoftware: boolean;
    } | null => {
      const attempts: Array<{
        type: 'webgl2' | 'webgl' | 'experimental-webgl';
        attrs: WebGLContextAttributes;
      }> = [
        {
          type: 'webgl2',
          attrs: {
            antialias: true,
            alpha: false,
            depth: true,
            stencil: false,
            powerPreference: 'high-performance',
            failIfMajorPerformanceCaveat: false,
          },
        },
        {
          type: 'webgl2',
          attrs: {
            antialias: false,
            alpha: false,
            depth: true,
            stencil: false,
            powerPreference: 'default',
            failIfMajorPerformanceCaveat: false,
          },
        },
        {
          type: 'webgl',
          attrs: {
            antialias: false,
            alpha: false,
            depth: true,
            stencil: false,
            powerPreference: 'default',
            failIfMajorPerformanceCaveat: false,
          },
        },
        {
          type: 'experimental-webgl',
          attrs: {
            antialias: false,
            alpha: false,
            depth: true,
            stencil: false,
            failIfMajorPerformanceCaveat: false,
          },
        },
      ];

      for (const attempt of attempts) {
        try {
          const testCanvas = document.createElement('canvas');
          const gl = testCanvas.getContext(attempt.type, attempt.attrs) as
            | WebGLRenderingContext
            | WebGL2RenderingContext
            | null;
          if (!gl || gl.isContextLost()) continue;

          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param) ?? '');
          const isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Disabled/i.test(gpu);

          const renderer = new THREE.WebGLRenderer({
            canvas: testCanvas,
            context: gl,
            antialias: Boolean(attempt.attrs.antialias) && !isSoftware,
            powerPreference: isSoftware ? 'default' : 'high-performance',
          });
          renderer.outputColorSpace = THREE.SRGBColorSpace;
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.08;
          renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio, 2));
          renderer.setSize(initW, initH);
          renderer.shadowMap.enabled = !isSoftware;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;

          return { renderer, canvas: testCanvas, isSoftware };
        } catch {
          // Try next progressively safer WebGL profile
        }
      }
      return null;
    };

    const webglInit = tryInitWebGL();
    if (webglInit) {
      this.renderer = webglInit.renderer;
      this.activeCanvas = webglInit.canvas;
      this.isSoftwareGl = webglInit.isSoftware;
      this.activeCanvas.addEventListener('webglcontextlost', this.handleContextLost);
      this.activeCanvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    } else {
      // Browser has GPU/WebGL completely disabled (e.g. sandboxed iframe): use Canvas 2D Perspective fallback cleanly!
      this.renderer = null;
      this.isSoftwareGl = true;
      const fallbackCanvas = document.createElement('canvas');
      this.fallbackRenderer = new CanvasFallbackRenderer(fallbackCanvas, initW, initH);
      this.activeCanvas = fallbackCanvas;
    }

    this.activeCanvas.style.display = 'block';
    this.activeCanvas.style.width = '100%';
    this.activeCanvas.style.height = '100%';
    container.appendChild(this.activeCanvas);

    // Scene & Studio Environment Map (RoomEnvironment whenever WebGL renderer is active)
    this.scene = new THREE.Scene();
    if (this.renderer) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch {
        // Fallback cleanly if restricted WebGL1 context lacks half-float PMREM support
      }
    }

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.15, 650);

    // Procedural Sky Dome with gently drifting clouds (horizon seamlessly matches FogExp2)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2e6bb0) },
        horizonColor: { value: new THREE.Color(0xd7e3ef) },
        sunDir: { value: new THREE.Vector3(0.45, 0.38, -0.8).normalize() },
        sunColor: { value: new THREE.Color(0xfff1cc) },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float uTime;
        varying vec3 vWorldDir;

        float cloudHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float cloudNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x),
            mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float cloudFbm(vec2 p) {
          float v = 0.0;
          v += 0.55 * cloudNoise(p);
          v += 0.30 * cloudNoise(p * 2.13 + vec2(3.7, 1.9));
          v += 0.15 * cloudNoise(p * 4.41 - vec2(1.4, 5.2));
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunAmt, 36.0) * 0.45;
          col += sunColor * pow(sunAmt, 320.0) * 0.85;

          // Gently drifting soft atmospheric clouds above the horizon
          if (dir.y > 0.03) {
            vec2 cloudUv = (dir.xz / (dir.y + 0.22)) * 1.15 + vec2(uTime * 0.011, uTime * 0.005);
            float c = cloudFbm(cloudUv);
            float cloudMask = smoothstep(0.54, 0.80, c) * smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.68, 0.98, dir.y));
            vec3 cloudTint = mix(horizonColor * 0.92 + vec3(0.14), sunColor * 1.05, 0.28 + 0.45 * pow(sunAmt, 3.0));
            col = mix(col, cloudTint, cloudMask * 0.46);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), this.skyMat);
    skyDome.frustumCulled = false;
    this.scene.add(skyDome);

    // 3-Point Outdoor Daylight Rig: Warm Directional Key + Cool Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight(0x9bc7f2, 0x5c624d, 0.75);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.0);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 160;
    const d = 46;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural Textures & Player Car
    const maxAniso = this.renderer ? this.renderer.capabilities.getMaxAnisotropy() : 1;
    this.textures = createProceduralTexturePack(maxAniso);

    this.scene.add(this.worldGroup);
    this.replayVisualGroup.visible = false;
    this.scene.add(this.replayVisualGroup);
    this.parkingAssistant = new ParkingAssistant3D(maxAniso);
    this.scene.add(this.parkingAssistant.root);
    this.playerRig = buildPlayerCar(this.textures);
    this.scene.add(this.playerRig.root);

    // Initialize real-time WebGLRenderTargets for Cockpit interior rearview + exterior wing mirrors
    if (this.renderer) {
      const rvW = this.isSoftwareGl ? 320 : 512;
      const rvH = this.isSoftwareGl ? 128 : 192;
      const wgW = this.isSoftwareGl ? 160 : 256;
      const wgH = this.isSoftwareGl ? 96 : 160;
      const rtOpts: THREE.RenderTargetOptions = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
      };
      this.rearviewRT = new THREE.WebGLRenderTarget(rvW, rvH, rtOpts);
      this.leftWingRT = new THREE.WebGLRenderTarget(wgW, wgH, rtOpts);
      this.rightWingRT = new THREE.WebGLRenderTarget(wgW, wgH, rtOpts);
      this.mirrorCamera.aspect = rvW / rvH;
      this.mirrorCamera.updateProjectionMatrix();
      this.wingMirrorCamera.aspect = wgW / wgH;
      this.wingMirrorCamera.updateProjectionMatrix();

      this.playerRig.rearviewMirrorMat.map = this.rearviewRT.texture;
      this.playerRig.rearviewMirrorMat.needsUpdate = true;
      this.playerRig.leftWingMirrorMat.map = this.leftWingRT.texture;
      this.playerRig.leftWingMirrorMat.needsUpdate = true;
      this.playerRig.rightWingMirrorMat.map = this.rightWingRT.texture;
      this.playerRig.rightWingMirrorMat.needsUpdate = true;
    }

    // Reusable GTA Police Patrol Cruiser, Dual Officers, Tow Truck, Roadblock Cones & Driver
    this.policeCruiserRig = buildPolicePatrolCar(this.textures);
    this.policeCruiserRig.root.visible = false;
    this.scene.add(this.policeCruiserRig.root);

    this.policeOfficerRig = buildPoliceOfficer(this.textures);
    this.policeOfficerRig.root.visible = false;
    this.scene.add(this.policeOfficerRig.root);

    this.trafficCopRig = buildPoliceOfficer(this.textures);
    this.trafficCopRig.root.visible = false;
    this.scene.add(this.trafficCopRig.root);

    this.arrestedDriverRig = buildRealisticPerson(this.textures, { role: 'driver' });
    this.arrestedDriverRig.root.visible = false;
    this.scene.add(this.arrestedDriverRig.root);

    this.towTruckRig = buildTowTruck(this.textures);
    this.towTruckRig.root.visible = false;
    this.scene.add(this.towTruckRig.root);

    for (let i = 0; i < 3; i++) {
      const cone = buildTrafficCone();
      cone.visible = false;
      this.scene.add(cone);
      this.policeCones.push(cone);
    }

    this.applyTimeOfDay(this.timeOfDay);
    this.loadRoute(this.routeId);

    // Pre-warm shaders once on GPU
    if (this.renderer && !this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    // Start loop
    this.lastTimeMs = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    if (!this.disposed) {
      this.lastTimeMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  public applyTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    if (tod === 'morning') {
      const fogColor = 0xcfe2f3;
      this.scene.background = new THREE.Color(fogColor);
      this.scene.fog = new THREE.FogExp2(fogColor, 0.0038);
      this.skyMat.uniforms.topColor.value.setHex(0x2867b2);
      this.skyMat.uniforms.horizonColor.value.setHex(fogColor);
      this.skyMat.uniforms.sunColor.value.setHex(0xfff9e6);
      this.skyMat.uniforms.sunDir.value.set(0.38, 0.58, -0.72).normalize();
      this.sunLight.color.setHex(0xfff8e6);
      this.sunLight.intensity = 2.15;
      this.hemiLight.color.setHex(0xa8d4ff);
      this.hemiLight.groundColor.setHex(0x636b55);
      this.hemiLight.intensity = 0.85;
      if (this.renderer) this.renderer.toneMappingExposure = 1.06;
      this.playerRig.headlightMat.emissiveIntensity = 0.8;
    } else if (tod === 'golden') {
      const fogColor = 0xdac8b4;
      this.scene.background = new THREE.Color(fogColor);
      this.scene.fog = new THREE.FogExp2(fogColor, 0.0042);
      this.skyMat.uniforms.topColor.value.setHex(0x2f568a);
      this.skyMat.uniforms.horizonColor.value.setHex(0xe8c39b);
      this.skyMat.uniforms.sunColor.value.setHex(0xffc980);
      this.skyMat.uniforms.sunDir.value.set(0.55, 0.25, -0.80).normalize();
      this.sunLight.color.setHex(0xffd7a3);
      this.sunLight.intensity = 2.25;
      this.hemiLight.color.setHex(0x8bb2de);
      this.hemiLight.groundColor.setHex(0x615241);
      this.hemiLight.intensity = 0.72;
      if (this.renderer) this.renderer.toneMappingExposure = 1.08;
      this.playerRig.headlightMat.emissiveIntensity = 1.6;
    } else {
      const fogColor = 0x26344a;
      this.scene.background = new THREE.Color(fogColor);
      this.scene.fog = new THREE.FogExp2(fogColor, 0.0052);
      this.skyMat.uniforms.topColor.value.setHex(0x0f172a);
      this.skyMat.uniforms.horizonColor.value.setHex(0x475569);
      this.skyMat.uniforms.sunColor.value.setHex(0xf97316);
      this.skyMat.uniforms.sunDir.value.set(0.45, 0.12, -0.88).normalize();
      this.sunLight.color.setHex(0xfba972);
      this.sunLight.intensity = 1.15;
      this.hemiLight.color.setHex(0x4f6d99);
      this.hemiLight.groundColor.setHex(0x212936);
      this.hemiLight.intensity = 0.58;
      if (this.renderer) this.renderer.toneMappingExposure = 1.15;
    }
    this.syncHeadlightVisual();
  }

  private syncHeadlightVisual(): void {
    if (this.headlightMode === 'high') {
      this.playerRig.headlightMat.emissiveIntensity = 6.0;
    } else if (this.headlightMode === 'dipped') {
      this.playerRig.headlightMat.emissiveIntensity = 2.8;
    } else {
      this.playerRig.headlightMat.emissiveIntensity = this.timeOfDay === 'dusk' ? 0.35 : 0.45;
    }
  }

  private syncRouteLaneGeometry(): void {
    if (this.route.lanesPerDirection === 2) {
      this.roadWidth = 15.6;
      this.rightLaneX = 5.75; // Outer right slow/normal lane
      this.fastRightLaneX = 1.95; // Inner right overtaking/fast lane
      this.leftLaneX = -5.75; // Outer oncoming lane
      this.fastLeftLaneX = -1.95; // Inner oncoming lane
    } else {
      this.roadWidth = ROAD_WIDTH;
      this.rightLaneX = RIGHT_LANE_X;
      this.fastRightLaneX = RIGHT_LANE_X;
      this.leftLaneX = LEFT_LANE_X;
      this.fastLeftLaneX = LEFT_LANE_X;
    }
  }

  public setSessionMode(mode: DrivingSessionMode): void {
    this.sessionMode = mode;
    this.emitHud();
  }

  public setCountryConfig(country: CountryCodeConfig): void {
    this.country = country;
    if (this.routeId === 'teacher_custom' && this.customRoute) {
      this.route = this.customRoute;
    } else {
      this.route = buildRouteForCountry(this.routeId, this.country);
    }
    this.syncRouteLaneGeometry();
    this.rebuildWorld();
    this.resetDriveState();
    this.emitHud();
  }

  public loadRoute(routeId: RouteId): void {
    this.routeId = routeId;
    if (routeId === 'teacher_custom' && this.customRoute) {
      this.route = this.customRoute;
    } else {
      this.customRoute = null;
      this.route = buildRouteForCountry(routeId, this.country);
    }
    this.syncRouteLaneGeometry();
    this.rebuildWorld();
    this.resetDriveState();
    this.emitHud();
  }

  public loadCustomRoute(route: RouteDefinition): void {
    this.customRoute = route;
    this.routeId = route.id;
    this.route = route;
    this.syncRouteLaneGeometry();
    this.rebuildWorld();
    this.resetDriveState();
    this.emitHud();
  }

  public startDrivingCustomRoute(route: RouteDefinition): void {
    this.audio.init();
    this.customRoute = route;
    this.routeId = route.id;
    this.route = route;
    this.syncRouteLaneGeometry();
    this.rebuildWorld();
    this.resetDriveState();
    this.phase = 'driving';
    this.captureReplayFrame(true);
    this.emitHud();
    this.emitReplaySnapshot();
  }

  public teleportToRoadZ(targetZ: number): void {
    const clampedZ = Math.min(-6, Math.max(this.route.finishZoneZ + 35, targetZ));
    this.carX = this.rightLaneX;
    this.carZ = clampedZ;
    this.carYaw = 0;
    this.speedMs = 0;
    this.steerInput = 0;
    this.pitchAngle = 0;
    this.rollAngle = 0;
    this.clearActiveInputs();
    this.playerRig.root.position.set(this.carX, 0, this.carZ);
    this.playerRig.root.rotation.set(0, this.carYaw, 0);
    // Re-arm checkpoints ahead of the teleported position so the teacher can demonstrate them cleanly
    for (const st of this.stops) {
      if (st.z < clampedZ) {
        st.evaluated = false;
        st.stoppedDuration = 0;
      }
    }
    for (const tl of this.trafficLights) {
      if (tl.z < clampedZ) {
        tl.evaluated = false;
        tl.waitedCleanly = false;
        tl.triggeredApproach = false;
      }
    }
    for (const cw of this.crosswalks) {
      if (cw.z < clampedZ) {
        cw.evaluated = false;
        cw.yieldedCleanly = false;
        cw.pedestrianActive = false;
        cw.pedestrianCrossed = false;
      }
    }
    for (const rb of this.roundabouts) {
      if (rb.centerZ < clampedZ) {
        rb.entered = false;
        rb.wentRightSide = false;
        rb.wentWrongWay = false;
        rb.yieldedToCirculating = false;
        rb.cutOffCirculating = false;
        rb.signaledExit = false;
        rb.speedViolated = false;
        rb.stoppedIllegally = false;
        rb.illegalStopTimer = 0;
        rb.evaluated = false;
      }
    }
    for (const jn of this.junctions) {
      if (jn.z < clampedZ) {
        jn.evaluated = false;
        jn.yieldedCleanly = false;
        jn.approachingCarTriggered = false;
      }
    }
    this.camPos.set(this.carX, 4.2, this.carZ + 9.5);
    this.camLook.set(this.carX, 1.35, this.carZ - 18);
    if (this.phase === 'paused') {
      this.phase = 'driving';
    }
    this.captureReplayFrame(true);
    this.emitHud();
    this.emitReplaySnapshot();
  }

  public startDriving(routeId?: RouteId): void {
    this.audio.init();
    if (routeId && routeId !== this.routeId) {
      this.routeId = routeId;
      if (routeId === 'teacher_custom' && this.customRoute) {
        this.route = this.customRoute;
      } else {
        this.customRoute = null;
        this.route = buildRouteForCountry(routeId, this.country);
      }
      this.syncRouteLaneGeometry();
      this.rebuildWorld();
    }
    this.resetDriveState();
    this.phase = 'driving';
    this.captureReplayFrame(true);
    this.emitHud();
    this.emitReplaySnapshot();
  }

  public returnToMenu(): void {
    this.clearReplayVisuals();
    this.replayPlaying = false;
    this.replaySavedLiveState = null;
    this.phase = 'menu';
    this.stopPoliceVoice();
    this.audio.setHorn(false);
    this.audio.setPoliceSiren(false);
    this.audio.updateEngine(0, 0, 0, false);
    this.resetDriveState();
    this.emitHud();
    this.emitReplaySnapshot();
  }

  // ==================== 3D REPLAY PUBLIC CONTROLS ====================

  public enterReplay(focusEventId?: string, returnPhase: 'finished' | 'paused' = 'finished'): boolean {
    if (this.replayFrames.length === 0) return false;

    // Save exact live state if pausing mid-drive so user can resume driving cleanly after reviewing replay
    if (returnPhase === 'paused') {
      this.replaySavedLiveState = {
        carX: this.carX,
        carZ: this.carZ,
        carYaw: this.carYaw,
        speedMs: this.speedMs,
        steerInput: this.steerInput,
        pitchAngle: this.pitchAngle,
        rollAngle: this.rollAngle,
        blinkerLeft: this.blinkerLeft,
        blinkerRight: this.blinkerRight,
        hazardLights: this.hazardLights,
        headlightMode: this.headlightMode,
        trafficLights: this.trafficLights.map((tl) => tl.state),
        aiCars: this.aiCars.map((ai) => ({ x: ai.x, z: ai.z, yaw: ai.headingY })),
        pedestrians: this.crosswalks.map((cw) =>
          cw.pedestrians.map((p) => ({ x: p.x, z: p.z, yaw: p.rig.root.rotation.y }))
        ),
      };
    } else {
      this.replaySavedLiveState = null;
    }

    this.replayReturnPhase = returnPhase;
    this.clearActiveInputs();
    this.stopPoliceVoice();
    this.audio.setHorn(false);
    this.audio.setPoliceSiren(false);
    this.audio.updateEngine(0, 0, 0, false);

    // Clear active police arrest/fine rigs so the road scene is crystal-clear during replay
    if (this.policeSeq) {
      this.policeSeq = null;
    }
    this.resetPoliceVisuals();
    this.parkingAssistant.hide();

    this.phase = 'replay';
    this.replayAutoPausedIds.clear();
    this.replayOrbitAngle = 0.65;
    this.buildReplayVisuals();

    const errors = this.events.filter((e) => e.severity !== 'compliant');
    const targetEvent =
      (focusEventId ? this.events.find((e) => e.id === focusEventId) : null) ??
      (errors.length > 0 ? errors[errors.length - 1] : null);

    if (targetEvent) {
      const leadIn = 2.6;
      const startT = Math.max(0, targetEvent.timestampSec - leadIn);
      this.replayFocusedErrorId = targetEvent.id;
      this.replayTimeSec = startT;
      this.replayPlaybackRate = 0.5;
      this.replayPlaying = true;
      if (startT >= targetEvent.timestampSec - 0.05) {
        this.replayReachedEventId = targetEvent.id;
        this.replayReachedEventSeq++;
      } else {
        this.replayReachedEventId = null;
      }
    } else {
      this.replayFocusedErrorId = null;
      this.replayReachedEventId = null;
      this.replayTimeSec = 0;
      this.replayPlaybackRate = 1;
      this.replayPlaying = true;
    }

    this.applyReplayAtTime(this.replayTimeSec, true);
    this.emitHud();
    this.emitReplaySnapshot();
    return true;
  }

  public exitReplay(target: 'return' | 'menu' = 'return'): void {
    if (this.phase !== 'replay') return;
    this.replayPlaying = false;
    this.clearReplayVisuals();

    if (target === 'menu') {
      this.returnToMenu();
      return;
    }

    if (this.replayReturnPhase === 'paused' && this.replaySavedLiveState) {
      const s = this.replaySavedLiveState;
      this.carX = s.carX;
      this.carZ = s.carZ;
      this.carYaw = s.carYaw;
      this.speedMs = s.speedMs;
      this.steerInput = s.steerInput;
      this.pitchAngle = s.pitchAngle;
      this.rollAngle = s.rollAngle;
      this.blinkerLeft = s.blinkerLeft;
      this.blinkerRight = s.blinkerRight;
      this.hazardLights = s.hazardLights;
      this.headlightMode = s.headlightMode;
      this.syncHeadlightVisual();
      this.playerRig.root.position.set(this.carX, 0, this.carZ);
      this.playerRig.root.rotation.set(0, this.carYaw, 0);
      this.playerRig.bodyGroup.rotation.set(this.pitchAngle, 0, this.rollAngle);
      for (let i = 0; i < this.trafficLights.length && i < s.trafficLights.length; i++) {
        this.trafficLights[i].state = s.trafficLights[i];
        this.trafficLights[i].rig.setState(s.trafficLights[i]);
      }
      for (let i = 0; i < this.aiCars.length && i < s.aiCars.length; i++) {
        this.aiCars[i].x = s.aiCars[i].x;
        this.aiCars[i].z = s.aiCars[i].z;
        this.aiCars[i].headingY = s.aiCars[i].yaw;
        this.aiCars[i].rig.root.position.set(s.aiCars[i].x, 0, s.aiCars[i].z);
        this.aiCars[i].rig.root.rotation.y = s.aiCars[i].yaw;
      }
      for (let ci = 0; ci < this.crosswalks.length && ci < s.pedestrians.length; ci++) {
        const cw = this.crosswalks[ci];
        for (let pi = 0; pi < cw.pedestrians.length && pi < s.pedestrians[ci].length; pi++) {
          const p = cw.pedestrians[pi];
          const savedP = s.pedestrians[ci][pi];
          p.x = savedP.x;
          p.z = savedP.z;
          p.rig.root.position.set(savedP.x, 0.14, savedP.z);
          p.rig.root.rotation.y = savedP.yaw;
        }
      }
      this.replaySavedLiveState = null;
      this.phase = 'paused';
    } else {
      this.phase = 'finished';
    }

    this.emitHud();
    this.emitReplaySnapshot();
  }

  public setReplayPlaying(playing: boolean): void {
    if (this.phase !== 'replay') return;
    const duration = this.getReplayDurationSec();
    if (playing && this.replayTimeSec >= duration - 0.05) {
      this.replayTimeSec = 0;
      this.replayAutoPausedIds.clear();
    }
    this.replayPlaying = playing;
    this.emitReplaySnapshot();
  }

  public toggleReplayPlaying(): void {
    this.setReplayPlaying(!this.replayPlaying);
  }

  public seekReplay(timeSec: number): void {
    if (this.phase !== 'replay' || this.replayFrames.length === 0) return;
    const duration = this.getReplayDurationSec();
    const clamped = THREE.MathUtils.clamp(timeSec, 0, duration);
    this.replayTimeSec = clamped;
    // Allow auto-pausing again on errors that occur AFTER the newly scrubbed timestamp
    for (const evt of this.events) {
      if (evt.timestampSec > clamped + 0.15) {
        this.replayAutoPausedIds.delete(evt.id);
      }
    }
    this.applyReplayAtTime(clamped, false);
    this.emitReplaySnapshot();
  }

  public jumpToReplayError(
    eventId: string,
    leadInSec = 2.6,
    recommendedCamera?: ReplayCameraPreset
  ): void {
    if (this.phase !== 'replay') {
      this.enterReplay(eventId, this.replayReturnPhase);
      if (recommendedCamera) {
        this.replayCameraPreset = recommendedCamera;
        this.emitReplaySnapshot();
      }
      return;
    }
    const evt = this.events.find((e) => e.id === eventId);
    if (!evt) return;
    this.replayFocusedErrorId = evt.id;
    this.replayAutoPausedIds.delete(evt.id);
    if (recommendedCamera) {
      this.replayCameraPreset = recommendedCamera;
    }
    const duration = this.getReplayDurationSec();
    const targetT = THREE.MathUtils.clamp(evt.timestampSec - leadInSec, 0, duration);
    this.replayTimeSec = targetT;
    this.replayPlaying = true;
    if (targetT >= evt.timestampSec - 0.05) {
      this.replayReachedEventId = evt.id;
      this.replayReachedEventSeq++;
    } else {
      this.replayReachedEventId = null;
    }
    this.applyReplayAtTime(targetT, true);
    this.emitReplaySnapshot();
  }

  public setReplaySpeed(rate: 0.25 | 0.5 | 1 | 2): void {
    this.replayPlaybackRate = rate;
    this.emitReplaySnapshot();
  }

  public setReplayCameraPreset(preset: ReplayCameraPreset): void {
    this.replayCameraPreset = preset;
    this.emitReplaySnapshot();
  }

  public cycleReplayCameraPreset(): void {
    const order: ReplayCameraPreset[] = ['chase', 'aerial', 'orbit', 'cockpit'];
    const idx = order.indexOf(this.replayCameraPreset);
    this.replayCameraPreset = order[(idx + 1) % order.length];
    this.emitReplaySnapshot();
  }

  public setReplayAutoPauseOnErrors(enabled: boolean): void {
    this.replayAutoPauseOnErrors = enabled;
    this.emitReplaySnapshot();
  }

  public getReplaySnapshot(): ReplaySnapshot {
    const duration = this.getReplayDurationSec();
    return {
      active: this.phase === 'replay',
      playing: this.replayPlaying,
      currentTimeSec: this.replayTimeSec,
      durationSec: duration,
      playbackRate: this.replayPlaybackRate,
      cameraPreset: this.replayCameraPreset,
      focusedErrorId: this.replayFocusedErrorId,
      reachedEventId: this.replayReachedEventId,
      reachedEventSeq: this.replayReachedEventSeq,
      autoPauseOnErrors: this.replayAutoPauseOnErrors,
      speedKmh: Math.round(Math.abs(this.speedMs) * 3.6),
      activeSpeedLimit: this.replayActiveSpeedLimit,
      blinkerLeft: this.blinkerLeft,
      blinkerRight: this.blinkerRight,
      hazardLights: this.hazardLights,
      headlightMode: this.headlightMode,
      braking: this.brakeLevel > 0.05,
      zoneName: this.replayActiveZoneName,
      hasFrames: this.replayFrames.length > 1,
      frameCount: this.replayFrames.length,
    };
  }

  private getReplayDurationSec(): number {
    if (this.replayFrames.length === 0) return 0;
    return this.replayFrames[this.replayFrames.length - 1].t;
  }

  private emitReplaySnapshot(): void {
    this.callbacks.onReplayUpdate?.(this.getReplaySnapshot());
  }

  private captureReplayFrame(force = false): void {
    if (!force && this.replayFrames.length >= 6000) return;
    if (!force && this.replayFrames.length > 0) {
      const lastT = this.replayFrames[this.replayFrames.length - 1].t;
      if (this.elapsedSec - lastT < 0.045) return;
    }

    const zone = this.getActiveZone(this.carZ);
    const frame: ReplayFrame = {
      t: this.elapsedSec,
      x: this.carX,
      z: this.carZ,
      yaw: this.carYaw,
      speedKmh: Math.abs(this.speedMs) * 3.6,
      steer: this.steerInput,
      pitch: this.pitchAngle,
      roll: this.rollAngle,
      braking: this.brakeLevel > 0.05 || this.keys.handbrake,
      reversing: this.speedMs < -0.2,
      blinkerLeft: this.blinkerLeft,
      blinkerRight: this.blinkerRight,
      hazardLights: this.hazardLights,
      headlightMode: this.headlightMode,
      activeSpeedLimit: zone.limitKmh,
      zoneName: zone.zoneName,
      trafficLights: this.trafficLights.map((tl) => tl.state),
      crosswalkPedestrians: this.crosswalks.map((cw) =>
        cw.pedestrians.map((p) => ({
          x: p.x,
          z: p.z,
          yaw: p.rig.root.rotation.y,
          walking: p.state === 'crossing',
        }))
      ),
      aiCars: this.aiCars.map((ai) => ({
        x: ai.x,
        z: ai.z,
        yaw: ai.headingY,
        braking: ai.rig.brakeLightMat.emissiveIntensity > 1.2,
      })),
    };
    this.replayFrames.push(frame);
  }

  private clearReplayVisuals(): void {
    while (this.replayVisualGroup.children.length > 0) {
      const child = this.replayVisualGroup.children[0];
      this.replayVisualGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    }
    this.replayBeaconItems = [];
    this.replayVisualGroup.visible = false;
  }

  private buildReplayVisuals(): void {
    this.clearReplayVisuals();
    if (this.replayFrames.length < 2) return;

    // 1. Driven 3D Trajectory Ribbon slightly above asphalt (y = 0.09)
    const points: THREE.Vector3[] = [];
    const stride = Math.max(1, Math.floor(this.replayFrames.length / 700));
    for (let i = 0; i < this.replayFrames.length; i += stride) {
      const f = this.replayFrames[i];
      points.push(new THREE.Vector3(f.x, 0.09, f.z));
    }
    const lastF = this.replayFrames[this.replayFrames.length - 1];
    points.push(new THREE.Vector3(lastF.x, 0.09, lastF.z));

    const pathGeo = new THREE.BufferGeometry().setFromPoints(points);
    const pathMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
    });
    const pathLine = new THREE.Line(pathGeo, pathMat);
    pathLine.frustumCulled = false;
    this.replayVisualGroup.add(pathLine);

    // 2. 3D Error Pin Beacons at every infraction coordinate
    const errors = this.events.filter(
      (e) => e.severity !== 'compliant' && typeof e.carX === 'number' && typeof e.carZ === 'number'
    );
    for (const evt of errors) {
      const colorHex =
        evt.severity === 'very_grave' || evt.severity === 'grave'
          ? 0xf43f5e
          : evt.severity === 'medium'
            ? 0xf97316
            : 0xfacc15;

      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(evt.carX!, 0, evt.carZ!);

      const ringGeo = new THREE.RingGeometry(0.95, 1.38, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.08;
      beaconGroup.add(ring);

      const beamGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.35, 10);
      const beamMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 1.25;
      beaconGroup.add(beam);

      const diamondGeo = new THREE.OctahedronGeometry(0.42, 0);
      const diamondMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.35,
      });
      const diamond = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.position.y = 2.65;
      beaconGroup.add(diamond);

      this.replayVisualGroup.add(beaconGroup);
      this.replayBeaconItems.push({ eventId: evt.id, group: beaconGroup, diamond, ring });
    }

    this.replayVisualGroup.visible = true;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  private applyReplayAtTime(timeSec: number, snapCamera: boolean): void {
    const frames = this.replayFrames;
    if (frames.length === 0) return;

    // Binary search for bracketing frames
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= timeSec) lo = mid;
      else hi = mid;
    }

    const f0 = frames[lo];
    const f1 = frames[hi];
    const span = f1.t - f0.t;
    const alpha = span > 0.0001 ? THREE.MathUtils.clamp((timeSec - f0.t) / span, 0, 1) : 0;

    this.carX = THREE.MathUtils.lerp(f0.x, f1.x, alpha);
    this.carZ = THREE.MathUtils.lerp(f0.z, f1.z, alpha);
    this.carYaw = this.lerpAngle(f0.yaw, f1.yaw, alpha);
    const speedKmh = THREE.MathUtils.lerp(f0.speedKmh, f1.speedKmh, alpha);
    this.speedMs = (f0.reversing ? -1 : 1) * (speedKmh / 3.6);
    this.steerInput = THREE.MathUtils.lerp(f0.steer, f1.steer, alpha);
    this.pitchAngle = THREE.MathUtils.lerp(f0.pitch, f1.pitch, alpha);
    this.rollAngle = THREE.MathUtils.lerp(f0.roll, f1.roll, alpha);
    this.brakeLevel = f0.braking ? 1 : 0;
    this.blinkerLeft = f0.blinkerLeft;
    this.blinkerRight = f0.blinkerRight;
    this.hazardLights = f0.hazardLights;
    this.replayActiveSpeedLimit = f0.activeSpeedLimit;
    this.replayActiveZoneName = f0.zoneName;

    if (this.headlightMode !== f0.headlightMode) {
      this.headlightMode = f0.headlightMode;
      this.syncHeadlightVisual();
    }

    // Update 3D player car rig
    this.playerRig.root.position.set(this.carX, 0, this.carZ);
    this.playerRig.root.rotation.set(0, this.carYaw, 0);
    this.playerRig.bodyGroup.rotation.x = this.pitchAngle;
    this.playerRig.bodyGroup.rotation.z = this.rollAngle;

    const visualWheelSteer = this.steerInput * 0.42;
    this.playerRig.frontWheelPivots[0].rotation.y = visualWheelSteer;
    this.playerRig.frontWheelPivots[1].rotation.y = visualWheelSteer;
    this.playerRig.steeringWheelMesh.rotation.z = this.steerInput * 1.65;
    this.playerRig.brakeLightMat.emissiveIntensity = f0.braking ? 3.6 : 0.42;
    this.playerRig.reverseLightMat.emissiveIntensity = f0.reversing ? 2.4 : 0.0;

    // Blinker pulse synced to replay clock
    this.blinkerPulseOn =
      (this.blinkerLeft || this.blinkerRight || this.hazardLights) &&
      Math.floor(timeSec / 0.42) % 2 === 0;
    const blinkIntensity = this.blinkerPulseOn ? 3.6 : 0.0;
    this.playerRig.leftBlinkerMat.emissiveIntensity =
      this.blinkerLeft || this.hazardLights ? blinkIntensity : 0;
    this.playerRig.rightBlinkerMat.emissiveIntensity =
      this.blinkerRight || this.hazardLights ? blinkIntensity : 0;

    // Restore exact traffic light states
    for (let i = 0; i < this.trafficLights.length && i < f0.trafficLights.length; i++) {
      this.trafficLights[i].state = f0.trafficLights[i];
      this.trafficLights[i].rig.setState(f0.trafficLights[i]);
    }

    // Restore exact crosswalk pedestrian positions & walking animation
    for (let ci = 0; ci < this.crosswalks.length && ci < f0.crosswalkPedestrians.length; ci++) {
      const cw = this.crosswalks[ci];
      const p0List = f0.crosswalkPedestrians[ci];
      const p1List = f1.crosswalkPedestrians[ci] ?? p0List;
      for (let pi = 0; pi < cw.pedestrians.length && pi < p0List.length; pi++) {
        const actor = cw.pedestrians[pi];
        const a0 = p0List[pi];
        const a1 = p1List[pi] ?? a0;
        actor.x = THREE.MathUtils.lerp(a0.x, a1.x, alpha);
        actor.z = THREE.MathUtils.lerp(a0.z, a1.z, alpha);
        actor.rig.root.position.set(actor.x, 0.14, actor.z);
        actor.rig.root.rotation.y = this.lerpAngle(a0.yaw, a1.yaw, alpha);
        animateRealisticPerson(actor.rig, timeSec * 7.2, a0.walking ? 'walk' : 'idle');
      }
    }

    // Restore exact surrounding AI vehicle positions & brake lights
    for (let i = 0; i < this.aiCars.length && i < f0.aiCars.length; i++) {
      const ai = this.aiCars[i];
      const c0 = f0.aiCars[i];
      const c1 = f1.aiCars[i] ?? c0;
      const dx = c1.x - c0.x;
      const dz = c1.z - c0.z;
      // Avoid interpolating across AI respawn wrap jumps
      const isJump = dx * dx + dz * dz > 225;
      ai.x = isJump ? c0.x : THREE.MathUtils.lerp(c0.x, c1.x, alpha);
      ai.z = isJump ? c0.z : THREE.MathUtils.lerp(c0.z, c1.z, alpha);
      ai.headingY = isJump ? c0.yaw : this.lerpAngle(c0.yaw, c1.yaw, alpha);
      ai.rig.root.position.set(ai.x, 0, ai.z);
      ai.rig.root.rotation.y = ai.headingY;
      ai.rig.brakeLightMat.emissiveIntensity = c0.braking ? 3.2 : 0.35;
    }

    if (snapCamera) {
      const sinY = Math.sin(this.carYaw);
      const cosY = Math.cos(this.carYaw);
      if (this.replayCameraPreset === 'aerial') {
        this.camPos.set(this.carX + sinY * 10, 17.5, this.carZ + cosY * 10);
        this.camLook.set(this.carX - sinY * 6, 0.6, this.carZ - cosY * 6);
      } else {
        this.camPos.set(this.carX + sinY * 7.8, 3.25, this.carZ + cosY * 7.8);
        this.camLook.set(this.carX - sinY * 16, 1.35, this.carZ - cosY * 16);
      }
    }
  }

  private updateReplayPlayback(dt: number, realTimeSec: number): void {
    const duration = this.getReplayDurationSec();
    if (duration <= 0) return;

    // Gently animate 3D error pin beacons even when paused!
    for (const item of this.replayBeaconItems) {
      const isFocused = item.eventId === this.replayFocusedErrorId;
      item.diamond.rotation.y = realTimeSec * (isFocused ? 2.6 : 1.3);
      item.diamond.position.y = 2.65 + Math.sin(realTimeSec * 3.0) * 0.14;
      const ringScale = isFocused ? 1.25 + Math.sin(realTimeSec * 4.5) * 0.12 : 1.0;
      item.ring.scale.set(ringScale, ringScale, 1);
    }

    if (this.replayPlaying) {
      const prevTime = this.replayTimeSec;
      const nextTime = Math.min(duration, prevTime + dt * this.replayPlaybackRate);
      this.replayTimeSec = nextTime;

      // Spin wheels visually according to replayed speed
      this.wheelSpinAngle -= (this.speedMs / 0.34) * dt * this.replayPlaybackRate;
      for (const w of this.playerRig.wheelSpinMeshes) {
        w.rotation.x = this.wheelSpinAngle;
      }

      // Check if playback just reached a recorded infraction moment
      const errors = this.events.filter((e) => e.severity !== 'compliant');
      for (const evt of errors) {
        if (prevTime < evt.timestampSec && nextTime >= evt.timestampSec) {
          this.replayFocusedErrorId = evt.id;
          this.replayReachedEventId = evt.id;
          this.replayReachedEventSeq++;
          if (this.replayAutoPauseOnErrors && !this.replayAutoPausedIds.has(evt.id)) {
            this.replayAutoPausedIds.add(evt.id);
            this.replayTimeSec = evt.timestampSec;
            this.replayPlaying = false;
            this.applyReplayAtTime(this.replayTimeSec, false);
            this.emitReplaySnapshot();
            return;
          }
          // Even when auto-pause is off, emit immediately so voice-over narrates the reached event
          this.applyReplayAtTime(this.replayTimeSec, false);
          this.emitReplaySnapshot();
          break;
        }
      }

      if (this.replayTimeSec >= duration) {
        this.replayPlaying = false;
        this.applyReplayAtTime(duration, false);
        this.emitReplaySnapshot();
        return;
      }

      this.applyReplayAtTime(this.replayTimeSec, false);
      this.replayHudEmitTimer += dt;
      if (this.replayHudEmitTimer >= 0.08) {
        this.replayHudEmitTimer = 0;
        this.emitReplaySnapshot();
      }
    }
  }

  public togglePause(): void {
    if (this.policeSeq) return; // Keep police cinematic uninterrupted
    if (this.phase === 'driving') {
      this.captureReplayFrame(true);
      this.phase = 'paused';
      this.audio.setHorn(false);
      this.audio.setPoliceSiren(false);
      this.audio.updateEngine(0, 0, 0, false);
      this.emitHud();
      this.emitReplaySnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'driving';
      this.emitHud();
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode === 'orbit') {
      this.liveOrbitAngle = 0.55;
    }
    this.emitHud();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'aerial', 'orbit', 'cockpit', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    if (this.cameraMode === 'orbit') {
      this.liveOrbitAngle = 0.55;
    }
    this.emitHud();
  }

  public toggleLeftBlinker(): void {
    this.audio.init();
    this.hazardLights = false;
    this.blinkerLeft = !this.blinkerLeft;
    if (this.blinkerLeft) {
      this.blinkerRight = false;
      this.blinkerTimer = 0;
      this.blinkerPulseOn = true;
      this.audio.playBlinkerClick(true);
    }
    this.emitHud();
  }

  public toggleRightBlinker(): void {
    this.audio.init();
    this.hazardLights = false;
    this.blinkerRight = !this.blinkerRight;
    if (this.blinkerRight) {
      this.blinkerLeft = false;
      this.blinkerTimer = 0;
      this.blinkerPulseOn = true;
      this.audio.playBlinkerClick(true);
    }
    this.emitHud();
  }

  public toggleHazardLights(): void {
    this.audio.init();
    this.hazardLights = !this.hazardLights;
    if (this.hazardLights) {
      this.blinkerLeft = false;
      this.blinkerRight = false;
      this.blinkerTimer = 0;
      this.blinkerPulseOn = true;
      this.audio.playBlinkerClick(true);
    }
    this.emitHud();
  }

  public cycleHeadlights(): void {
    const order: HeadlightMode[] = ['off', 'dipped', 'high'];
    const idx = order.indexOf(this.headlightMode);
    this.headlightMode = order[(idx + 1) % order.length];
    this.syncHeadlightVisual();
    this.emitHud();
  }

  public setHeadlightMode(mode: HeadlightMode): void {
    this.headlightMode = mode;
    this.syncHeadlightVisual();
    this.emitHud();
  }

  public setTouchControl(control: 'up' | 'down' | 'left' | 'right', active: boolean): void {
    this.touchControls[control] = active;
  }

  public triggerHorn(active: boolean): void {
    this.audio.init();
    const wasPressed = this.keys.horn;
    this.keys.horn = active;
    this.audio.setHorn(active && this.phase === 'driving');

    // Evaluate Cabo Verde / Country Horn rules on press (CV Manual p. 14 & B20)
    if (active && !wasPressed && this.phase === 'driving' && this.hornCooldown <= 0) {
      const zone = this.getActiveZone(this.carZ);
      const r = this.country.rules;
      const b20Code = this.country.signs.NO_HORN.code;

      if (zone.noHornZone) {
        this.hornCooldown = 5.5;
        this.recordRuleEvent(
          b20Code,
          'Sinal sonoro em zona proibida',
          `Utilizou a buzina em zona de proibição de sinais sonoros (${zone.zoneName}).`,
          'minor',
          -r.penalties.minor,
          'NO_HORN'
        );
      } else if (this.timeOfDay === 'dusk' && zone.isUrban && r.hornForbiddenNightUrban) {
        this.hornCooldown = 5.5;
        this.recordRuleEvent(
          b20Code,
          'Buzina proibida à noite dentro da localidade',
          'De noite dentro das localidades é proibido usar sinais sonoros; devem ser substituídos por sinais luminosos.',
          'minor',
          -r.penalties.minor,
          'NO_HORN'
        );
      } else if (zone.isUrban && r.hornForbiddenUrbanDayUnlessDanger) {
        // Check if there is genuine imminent danger (nearby pedestrian or very close car)
        const nearDanger =
          this.aiCars.some((ai) => Math.hypot(ai.x - this.carX, ai.z - this.carZ) < 16) ||
          this.crosswalks.some(
            (cw) => cw.pedestrianActive && Math.abs(this.carZ - cw.z) < 22
          );
        if (!nearDanger) {
          this.hornCooldown = 6.0;
          this.recordRuleEvent(
            b20Code,
            'Uso indevido da buzina na localidade',
            'Dentro das localidades a buzina só é permitida em caso de manifesta necessidade ou perigo iminente, nunca como protesto.',
            'minor',
            -r.penalties.minor,
            'NO_HORN'
          );
        }
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.isMutedFlag = muted;
    this.audio.setMuted(muted);
    if (muted) this.stopPoliceVoice();
  }

  public setInstructorSeated(visible: boolean): void {
    this.playerRig.instructorPassenger.visible = visible;
  }

  public setParkingAssistEnabled(enabled: boolean): void {
    this.parkingAssistEnabled = enabled;
    if (!enabled) {
      this.parkingAssistant.hide();
    }
    this.emitHud();
  }

  public setPoliceModeEnabled(enabled: boolean): void {
    this.policeModeEnabled = enabled;
    if (!enabled && this.policeSeq) {
      this.resetPoliceVisuals();
      this.policeSeq = null;
    }
    this.emitHud();
  }

  public dismissPoliceFine(): void {
    if (!this.policeSeq || this.policeSeq.kind !== 'fine') return;
    if (this.policeSeq.fineStage === 'ticket_shown' || this.policeSeq.fineStage === 'writing_ticket') {
      this.policeSeq.fineStage = 'officer_depart';
      this.policeSeq.stageTimer = 0;
      this.policeSeq.departDoorOpenSoundPlayed = false;
      this.policeSeq.departDoorCloseSoundPlayed = false;
      // Grant automatic post-fine recovery grace so the driver can safely merge back onto the road
      // (e.g. if fined on the shoulder/berma or solid line) without triggering an instant repeat fine!
      this.postFineRecoveryActive = true;
      this.postFineGraceTimer = 10.0;
      this.shoulderCooldown = Math.max(this.shoulderCooldown, 6.0);
      this.solidLineCooldown = Math.max(this.solidLineCooldown, 6.0);
      if (this.policeOfficerRig.ticketPadMesh) {
        this.policeOfficerRig.ticketPadMesh.visible = false;
      }
      this.audio.setPoliceSiren(false);
      this.speakPoliceVoice(
        'Multa regularizada. Vamos reabrir a estrada. Regresse à sua via com segurança.',
        'fine_release'
      );
      this.emitHud();
    }
  }

  private speakPoliceVoice(line: string, key?: string): void {
    if (this.policeSeq) {
      if (key && this.policeSeq.lastSpokenKey === key) return;
      if (key) this.policeSeq.lastSpokenKey = key;
      this.policeSeq.voiceLine = line;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !this.isMutedFlag) {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(line);
        utt.lang = this.country.speechLang || 'pt-PT';
        utt.rate = 0.98;
        utt.pitch = 0.84;
        utt.volume = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const preferredLang = (this.country.speechLang || 'pt-PT').toLowerCase();
        const ptVoice =
          voices.find((v) => v.lang.toLowerCase() === preferredLang) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptVoice) utt.voice = ptVoice;
        window.speechSynthesis.speak(utt);
      } catch {
        // Speech synthesis unavailable in headless/sandbox browser
      }
    }
    this.emitHud();
  }

  private stopPoliceVoice(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancellation error
      }
    }
  }

  private resetPoliceVisuals(): void {
    this.stopPoliceVoice();
    this.audio.setPoliceSiren(false);
    this.departingCruiser = null;
    this.policeCruiserRig.root.visible = false;
    this.policeCruiserRig.frontDoorPivot.rotation.y = 0;
    this.policeCruiserRig.leftFrontDoorPivot.rotation.y = 0;
    this.policeCruiserRig.rearDoorPivot.rotation.y = 0;
    this.policeCruiserRig.detainedDriver.visible = false;
    this.policeCruiserRig.sirenPointLight.intensity = 0;
    this.policeCruiserRig.redGlowMesh.visible = false;
    this.policeCruiserRig.blueGlowMesh.visible = false;
    this.policeOfficerRig.root.visible = false;
    if (this.policeOfficerRig.ticketPadMesh) this.policeOfficerRig.ticketPadMesh.visible = false;
    if (this.policeOfficerRig.cuffsMesh) this.policeOfficerRig.cuffsMesh.visible = false;
    if (this.policeOfficerRig.batonMesh) this.policeOfficerRig.batonMesh.visible = false;
    this.trafficCopRig.root.visible = false;
    if (this.trafficCopRig.batonMesh) this.trafficCopRig.batonMesh.visible = false;
    if (this.trafficCopRig.ticketPadMesh) this.trafficCopRig.ticketPadMesh.visible = false;
    if (this.trafficCopRig.cuffsMesh) this.trafficCopRig.cuffsMesh.visible = false;
    for (const cone of this.policeCones) cone.visible = false;
    this.towTruckRig.root.visible = false;
    this.towTruckRig.bedPivot.rotation.x = 0;
    this.towTruckRig.winchCable.visible = false;
    this.towTruckRig.beaconLight.intensity = 0;
    this.towTruckRig.amberGlowMesh.visible = false;
    this.arrestedDriverRig.root.visible = false;
    this.playerRig.driverDoorPivot.rotation.y = 0;
    this.playerRig.seatedDriver.visible = true;
    this.playerRig.root.position.set(this.carX, 0, this.carZ);
    this.playerRig.root.rotation.set(0, this.carYaw, 0);
  }

  private clearActiveInputs(): void {
    this.keys.up = false;
    this.keys.down = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.handbrake = false;
    this.touchControls.up = false;
    this.touchControls.down = false;
    this.touchControls.left = false;
    this.touchControls.right = false;
    this.throttleLevel = 0;
    this.brakeLevel = 0;
  }

  private resetDriveState(): void {
    this.clearActiveInputs();
    this.carX = this.rightLaneX;
    this.carZ = -6;
    this.postFineRecoveryActive = false;
    this.postFineGraceTimer = 0;
    this.carYaw = 0;
    this.speedMs = 0;
    this.steerInput = 0;
    this.pitchAngle = 0;
    this.rollAngle = 0;
    this.wheelSpinAngle = 0;
    this.blinkerLeft = false;
    this.blinkerRight = false;
    this.hazardLights = false;
    // Start with lights off so student actively practices lighting rules at Dusk or C-Médios!
    this.headlightMode = 'off';
    this.syncHeadlightVisual();
    this.blinkerTimer = 0;
    this.blinkerPulseOn = false;
    this.activeParkingAssist = null;
    this.parkingCompletedIds.clear();
    this.parkingSignaledIds.clear();
    this.parkingHoldTimers.clear();
    this.parkingAssistant.hide();

    this.score = 100;
    this.elapsedSec = 0;
    this.events = [];
    this.latestEvent = null;
    this.latestEventTimer = 0;
    this.eventSeq = 0;
    this.counts = { compliant: 0, minor: 0, medium: 0, grave: 0, veryGrave: 0 };
    this.disqualifiedReason = null;
    this.graveCollisions = 0;

    // Reset 3D Replay buffer & visuals for the new run
    this.replayFrames = [];
    this.replayRecordTimer = 0;
    this.replayPlaying = false;
    this.replayTimeSec = 0;
    this.replayFocusedErrorId = null;
    this.replayReachedEventId = null;
    this.replayReachedEventSeq = 0;
    this.replayAutoPausedIds.clear();
    this.replaySavedLiveState = null;
    this.clearReplayVisuals();

    this.lastSpeedLimit = this.route.zones[0]?.limitKmh ?? this.country.speeds.urbanDL;
    this.speedGraceTimer = 0;
    this.speedingTimer = 0;
    this.speedingCooldown = 0;
    this.wrongWayTimer = 0;
    this.wrongWayCooldown = 0;
    this.solidLineCooldown = 0;
    this.shoulderCooldown = 0;
    this.tailgateTimer = 0;
    this.tailgateCooldown = 0;
    this.noLightsTimer = 0;
    this.noLightsCooldown = 0;
    this.highBeamDazzleCooldown = 0;
    this.hornCooldown = 0;
    this.mandatoryLightsRewarded = false;

    this.prevLane = 'right';
    this.leftLaneEnteredWithSignal = false;
    this.wasOnMainCorridor = true;
    this.turnEvalCooldown = 0;
    this.ringWrongWayTimer = 0;
    this.ringWrongWayCooldown = 0;
    this.cyclistClearanceCooldown = 0;
    this.schoolZoneRewarded = false;
    this.schoolZoneViolated = false;
    this.roadworkRewarded = false;
    this.enteredFinishWithSignal = false;
    this.isCarOffRoad = false;

    for (const ss of this.sideStops) {
      ss.evaluated = false;
      ss.stoppedDuration = 0;
    }

    // Reset checkpoints
    for (const st of this.stops) {
      st.evaluated = false;
      st.stoppedDuration = 0;
    }
    for (const tl of this.trafficLights) {
      tl.triggeredApproach = false;
      tl.state = 'green';
      tl.stateTimer = tl.cycleOffset;
      tl.evaluated = false;
      tl.waitedCleanly = false;
      tl.rig.setState('green');
    }
    for (const cw of this.crosswalks) {
      cw.pedestrianActive = false;
      cw.pedestrianX = this.roadWidth / 2 + 0.85;
      cw.pedestrianWaiting = true;
      cw.pedestrianCrossed = false;
      cw.evaluated = false;
      cw.yieldedCleanly = false;
      for (const actor of cw.pedestrians) {
        actor.x = actor.homeX;
        actor.z = actor.homeZ;
        actor.state = 'waiting';
        actor.walkPhase = 0;
        actor.rig.root.position.set(actor.x, 0.14, actor.z);
        actor.rig.root.rotation.y = actor.dir < 0 ? -Math.PI / 2 : Math.PI / 2;
        animateRealisticPerson(actor.rig, 0, 'idle');
      }
    }
    for (const rw of this.roadworks) {
      rw.conesHit.clear();
      rw.evaluated = false;
    }
    for (const rb of this.roundabouts) {
      rb.entered = false;
      rb.wentRightSide = false;
      rb.wentWrongWay = false;
      rb.yieldedToCirculating = false;
      rb.cutOffCirculating = false;
      rb.signaledExit = false;
      rb.speedViolated = false;
      rb.stoppedIllegally = false;
      rb.illegalStopTimer = 0;
      rb.evaluated = false;
    }
    for (const jn of this.junctions) {
      jn.evaluated = false;
      jn.yieldedCleanly = false;
      jn.approachingCarTriggered = false;
    }
    for (const c of this.cones) {
      c.hit = false;
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.rotation.set(0, 0, 0);
    }

    this.resetAiTrafficPositions();
    this.policeSeq = null;
    this.policeCooldown = 0;
    this.resetPoliceVisuals();

    this.playerRig.root.position.set(this.carX, 0, this.carZ);
    this.playerRig.root.rotation.set(0, 0, 0);
    this.camPos.set(this.carX, 3.6, this.carZ + 7.8);
    this.camLook.set(this.carX, 1.3, this.carZ - 16);
  }

  private clearWorldGroup(): void {
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    this.stops = [];
    this.trafficLights = [];
    this.crosswalks = [];
    this.roadworks = [];
    this.roundabouts = [];
    this.junctions = [];
    this.sideRoads = [];
    this.sideStops = [];
    this.sideSigns = [];
    this.cones = [];
    this.beaconMats = [];
    this.aiCars = [];
    this.sidewalkWalkers = [];
    this.buildingColliders = [];
    this.skyBirds = [];
  }

  /**
   * Extends a PBR MeshStandardMaterial with GPU wind sway via onBeforeCompile.
   * Uses each instance's world XZ position as a rolling gust phase so every tree, palm,
   * and grass tuft sways organically with locked roots and full PBR lighting/shadows.
   */
  private applyWindSway(
    mat: THREE.MeshStandardMaterial,
    amplitude: number,
    speed: number,
    baseY: number,
    topY: number,
    leafFlutter = 0.0
  ): void {
    const timeUniform = this.windTimeUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = timeUniform;
      shader.uniforms.uWindAmp = { value: amplitude };
      shader.uniforms.uWindSpeed = { value: speed };
      shader.uniforms.uWindBaseY = { value: baseY };
      shader.uniforms.uWindTopY = { value: topY };
      shader.uniforms.uLeafFlutter = { value: leafFlutter };

      shader.vertexShader =
        `
        uniform float uWindTime;
        uniform float uWindAmp;
        uniform float uWindSpeed;
        uniform float uWindBaseY;
        uniform float uWindTopY;
        uniform float uLeafFlutter;
        ` + shader.vertexShader;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 windAnchor = vec2(0.0);
        #ifdef USE_INSTANCING
          windAnchor = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          windAnchor = vec2(modelMatrix[3][0], modelMatrix[3][2]);
        #endif
        float heightFactor = smoothstep(uWindBaseY, uWindTopY, position.y);
        float gustPhase = uWindTime * uWindSpeed + windAnchor.x * 0.085 + windAnchor.y * 0.055;
        float swayMain = sin(gustPhase) * 0.72 + sin(gustPhase * 2.17 + 1.3) * 0.28;
        float swayCross = cos(gustPhase * 0.83 + 0.7) * 0.48;
        float flutter = uLeafFlutter * sin(uWindTime * (uWindSpeed * 3.1) + position.x * 3.7 + position.z * 3.1 + windAnchor.y * 0.3);
        transformed.x += (swayMain * uWindAmp + flutter) * heightFactor;
        transformed.z += (swayCross * uWindAmp + flutter * 0.65) * heightFactor;
        transformed.y += abs(flutter) * 0.35 * heightFactor;
        `
      );
    };
    mat.customProgramCacheKey = () =>
      `wind_sway_${amplitude.toFixed(3)}_${speed.toFixed(2)}_${baseY.toFixed(2)}_${topY.toFixed(2)}_${leafFlutter.toFixed(3)}`;
  }

  /**
   * Computes curb/sidewalk gaps along either side (+1 right, -1 left) so curbs never
   * block roundabouts, 4-way crossroads, or left/right T-junction side roads!
   */
  private getSideRoadOpenings(side: -1 | 1): Array<{ minZ: number; maxZ: number }> {
    const gaps: Array<{ minZ: number; maxZ: number }> = [];

    for (const rb of this.route.roundabouts) {
      const r = rb.outerRadius + 2.5;
      gaps.push({ minZ: rb.centerZ - r, maxZ: rb.centerZ + r });
    }
    for (const tl of this.route.trafficLights) {
      const cz = tl.gantryZ - 6.5;
      gaps.push({ minZ: cz - 6.6, maxZ: cz + 6.6 });
    }
    for (const st of this.route.stops) {
      if (st.hasCrossRoad) {
        const cz = st.z - 6.8;
        gaps.push({ minZ: cz - 6.2, maxZ: cz + 6.2 });
      }
    }
    for (const jn of this.route.junctions) {
      if (jn.kind === 'crossroad_yield') {
        gaps.push({ minZ: jn.z - 6.2, maxZ: jn.z + 6.2 });
      } else if (jn.kind === 't_right' && side === 1) {
        gaps.push({ minZ: jn.z - 5.6, maxZ: jn.z + 5.6 });
      } else if (jn.kind === 't_left' && side === -1) {
        gaps.push({ minZ: jn.z - 5.6, maxZ: jn.z + 5.6 });
      }
    }

    // Carve smooth right-side curb/sidewalk openings for recessed parallel parking bays
    if (side === 1) {
      for (const pz of this.route.parkingZones) {
        if (pz.style === 'parallel_layby') {
          const halfOpening = pz.bayLength / 2 + 5.6;
          gaps.push({ minZ: pz.centerZ - halfOpening, maxZ: pz.centerZ + halfOpening });
        }
      }
    }

    // Sort descending by maxZ (closer to 0 first)
    gaps.sort((a, b) => b.maxZ - a.maxZ);
    return gaps;
  }

  private getParkingPocketAt(x: number, z: number, padZ = 0): ParkingZone | null {
    for (const pz of this.route.parkingZones) {
      if (pz.style !== 'parallel_layby') continue;
      const halfSpanZ = pz.bayLength / 2 + 5.2 + padZ;
      if (
        Math.abs(z - pz.centerZ) <= halfSpanZ &&
        x >= this.roadWidth / 2 - 1.2 &&
        x <= pz.bayCenterX + pz.bayWidth / 2 + 0.35
      ) {
        return pz;
      }
    }
    return null;
  }

  private getActiveRoundabout(x: number, z: number, pad = 4): RoundaboutCheckpoint | null {
    for (const rb of this.roundabouts) {
      if (Math.hypot(x, z - rb.centerZ) <= rb.outerRadius + pad) {
        return rb;
      }
    }
    return null;
  }

  private isInsideAnyRoundaboutZ(z: number, pad = 2): boolean {
    for (const rb of this.route.roundabouts) {
      if (Math.abs(z - rb.centerZ) <= rb.outerRadius + pad) return true;
    }
    return false;
  }

  private rebuildWorld(): void {
    this.syncRouteLaneGeometry();
    this.clearWorldGroup();

    const routeLen = this.route.lengthM;
    // Extend roads far past the finish line (+340m) into the distant horizon fog so no road dead-ends at a mountain!
    const roadStartZ = 140;
    const roadEndZ = -routeLen - 340;
    const totalRoadLen = roadStartZ - roadEndZ;
    const roadCenterZ = (roadStartZ + roadEndZ) / 2;
    const activeRoadW = this.roadWidth;

    // 1. Expansive outdoor terrain plane (photorealistic PBR meadow grass + blade bump & roughness)
    const groundGeo = new THREE.PlaneGeometry(700, totalRoadLen + 420);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassMap,
      bumpMap: this.textures.grassBump,
      bumpScale: 0.14,
      roughnessMap: this.textures.grassRoughness,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, -0.06, roadCenterZ);
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Distant realistic sculpted multi-ridge coastal mountains (vertex-colored foothills, volcanic slopes & granite peaks)
    const mountainGeos = createRealisticMountainGeometries();
    const mountainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: this.textures.grassBump,
      bumpScale: 0.28,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.16,
    });
    let hSeed = 421;
    const hRand = () => {
      hSeed = (hSeed * 16807) % 2147483647;
      return (hSeed - 1) / 2147483646;
    };

    // Place 2 sweeping depth layers (closer lush foothill ridges + grand tall alpine/volcanic backdrop peaks)
    const mtnPlacements: Array<Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; tint: number }>> = [
      [],
      [],
      [],
    ];
    const mtnTints = [0xf2f4f0, 0xe8ece5, 0xf6efe6, 0xdfe6ea];
    const ridgeCount = 66;
    for (let i = 0; i < ridgeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const isBackRow = i % 3 !== 0;
      // Keep mountain foothills cleanly clear of all road corridors and horizons (dist >= 172m)
      const dist = isBackRow ? 225 + hRand() * 85 : 172 + hRand() * 48;
      const z = roadStartZ + 80 - (i / ridgeCount) * (totalRoadLen + 320) + (hRand() - 0.5) * 40;
      const spanX = isBackRow ? 68 + hRand() * 58 : 42 + hRand() * 34;
      const spanZ = isBackRow ? 88 + hRand() * 72 : 52 + hRand() * 44;
      const peakH = isBackRow ? 46 + hRand() * 54 : 20 + hRand() * 22;
      const variant = Math.floor(hRand() * mountainGeos.length);
      mtnPlacements[variant].push({
        x: side * dist,
        y: -0.6,
        z,
        sx: spanX,
        sy: peakH,
        sz: spanZ,
        yaw: hRand() * Math.PI * 2,
        tint: mtnTints[Math.floor(hRand() * mtnTints.length)],
      });
    }

    mountainGeos.forEach((geo, vIdx) => {
      const list = mtnPlacements[vIdx];
      if (!list.length) {
        geo.dispose();
        return;
      }
      const mtnInst = new THREE.InstancedMesh(geo, mountainMat, list.length);
      list.forEach((m, idx) => {
        _dummy.position.set(m.x, m.y, m.z);
        _dummy.scale.set(m.sx, m.sy, m.sz);
        _dummy.rotation.set(0, m.yaw, 0);
        _dummy.updateMatrix();
        mtnInst.setMatrixAt(idx, _dummy.matrix);
        _color.setHex(m.tint);
        mtnInst.setColorAt(idx, _color);
      });
      mtnInst.instanceMatrix.needsUpdate = true;
      if (mtnInst.instanceColor) mtnInst.instanceColor.needsUpdate = true;
      mtnInst.computeBoundingSphere();
      this.worldGroup.add(mtnInst);
    });

    // 2. Main asphalt roadway (y = 0) — dynamically supports 1+1 (9.6m) and 2+2 multi-lane (15.6m) boulevards!
    const roadGeo = new THREE.PlaneGeometry(activeRoadW, totalRoadLen);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      roughnessMap: this.textures.asphaltRoughness,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0.04,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, 0.0, roadCenterZ);
    road.receiveShadow = true;
    this.worldGroup.add(road);

    // 3. Segmented raised curbs & weathered granite paver sidewalks (clean openings for every junction!)
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x7d848d,
      bumpMap: this.textures.sidewalkBump,
      bumpScale: 0.03,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.28,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      bumpMap: this.textures.sidewalkBump,
      bumpScale: 0.045,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.28,
    });

    for (const side of [-1, 1] as const) {
      const openings = this.getSideRoadOpenings(side);
      let cursorZ = roadStartZ;

      const addSegment = (segStartZ: number, segEndZ: number) => {
        const len = segStartZ - segEndZ;
        if (len < 1.5) return;
        const midZ = (segStartZ + segEndZ) / 2;

        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, len), curbMat);
        curb.position.set(side * (activeRoadW / 2 + 0.16), 0.08, midZ);
        curb.receiveShadow = true;
        this.worldGroup.add(curb);

        const sw = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, len), sidewalkMat);
        sw.position.set(side * (activeRoadW / 2 + 2.02), 0.07, midZ);
        sw.receiveShadow = true;
        this.worldGroup.add(sw);

        // Populate living sidewalks/curbs with realistic strolling pedestrians (GTA-style street life!)
        if (len >= 18 && this.sidewalkWalkers.length < 34) {
          const walkerCount = len >= 65 ? 2 : 1;
          for (let wi = 0; wi < walkerCount && this.sidewalkWalkers.length < 34; wi++) {
            const idx = this.sidewalkWalkers.length;
            const jacketHex = SIDEWALK_JACKET_PALETTE[(idx * 7 + (side > 0 ? 3 : 0)) % SIDEWALK_JACKET_PALETTE.length];
            const rig = buildRealisticPerson(this.textures, {
              role: 'civilian',
              jacketHex,
            });
            const minZ = segEndZ + 2.6;
            const maxZ = segStartZ - 2.6;
            const tFrac = walkerCount === 2 ? (wi === 0 ? 0.3 : 0.72) : 0.5;
            const startZ = maxZ - (maxZ - minZ) * tFrac;
            const lateralJitter = ((idx % 3) - 1) * 0.42;
            const walkerX = side * (activeRoadW / 2 + 1.92) + lateralJitter;
            const dir: 1 | -1 = idx % 2 === 0 ? -1 : 1;
            const speed = 1.05 + (idx % 5) * 0.14;
            rig.root.position.set(walkerX, 0.14, startZ);
            rig.root.rotation.y = dir > 0 ? 0 : Math.PI;
            this.worldGroup.add(rig.root);
            this.sidewalkWalkers.push({
              rig,
              x: walkerX,
              z: startZ,
              minZ,
              maxZ,
              dir,
              speed,
              walkPhase: idx * 1.37,
              baseY: 0.14,
            });
          }
        }
      };

      for (const gap of openings) {
        if (gap.maxZ < cursorZ) {
          addSegment(cursorZ, gap.maxZ);
        }
        cursorZ = Math.min(cursorZ, gap.minZ);
      }
      addSegment(cursorZ, roadEndZ);
    }

    // 4. Center Lane Markings (Dashed vs Solid Continuous Line per zone, skipping inside roundabouts/junctions!)
    const whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const crossRoadMat = new THREE.MeshStandardMaterial({
      color: 0x2c3038,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const yieldTrianglesMat = new THREE.MeshStandardMaterial({
      map: this.textures.yieldTrianglesMap,
      transparent: true,
      roughness: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    const isInsideIntersectionOrRoundabout = (z: number) => {
      if (this.isInsideAnyRoundaboutZ(z, 2.5)) return true;
      for (const tl of this.route.trafficLights) {
        if (Math.abs(z - (tl.gantryZ - 6.5)) < 6.8) return true;
      }
      for (const st of this.route.stops) {
        if (st.hasCrossRoad && Math.abs(z - (st.z - 6.8)) < 6.6) return true;
      }
      for (const jn of this.route.junctions) {
        if (Math.abs(z - jn.z) < 6.2) return true;
      }
      return false;
    };

    const dashPositions: Array<{ x: number; z: number }> = [];
    for (const zone of this.route.zones) {
      const solidCenter = zone.noOvertake || this.route.lanesPerDirection === 2;
      if (solidCenter) {
        // Place solid double center lines in 6m segments outside intersections/roundabouts
        const solidSegGeo = new THREE.PlaneGeometry(0.16, 6.0);
        solidSegGeo.rotateX(-Math.PI / 2);
        const mat = zone.isRoadworks ? yellowLineMat : whiteLineMat;
        for (let z = zone.startZ - 3; z > zone.endZ + 3; z -= 6.0) {
          if (isInsideIntersectionOrRoundabout(z)) continue;
          const l1 = new THREE.Mesh(solidSegGeo, mat);
          l1.position.set(-0.16, 0.022, z);
          const l2 = new THREE.Mesh(solidSegGeo, mat);
          l2.position.set(0.16, 0.022, z);
          this.worldGroup.add(l1, l2);
        }
      } else {
        for (let z = zone.startZ - 4; z > zone.endZ + 3; z -= 8.5) {
          if (isInsideIntersectionOrRoundabout(z)) continue;
          dashPositions.push({ x: 0, z });
        }
      }

      // On 2+2 multi-lane roads, add dashed intra-direction lane divider lines at x = ±3.85m
      if (this.route.lanesPerDirection === 2) {
        for (let z = zone.startZ - 4; z > zone.endZ + 3; z -= 8.0) {
          if (isInsideIntersectionOrRoundabout(z)) continue;
          dashPositions.push({ x: 3.85, z });
          dashPositions.push({ x: -3.85, z });
        }
      }
    }

    // Also continue dashed lane markings past the finish line into the horizon so roads visually extend forever
    for (let z = -routeLen - 20; z > roadEndZ + 12; z -= 9.5) {
      dashPositions.push({ x: 0, z });
      if (this.route.lanesPerDirection === 2) {
        dashPositions.push({ x: 3.85, z });
        dashPositions.push({ x: -3.85, z });
      }
    }

    if (dashPositions.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(0.18, 3.6);
      dashGeo.rotateX(-Math.PI / 2);
      const dashInst = new THREE.InstancedMesh(dashGeo, whiteLineMat, dashPositions.length);
      dashPositions.forEach((p, idx) => {
        _dummy.position.set(p.x, 0.022, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        dashInst.setMatrixAt(idx, _dummy.matrix);
      });
      dashInst.instanceMatrix.needsUpdate = true;
      dashInst.computeBoundingSphere();
      this.worldGroup.add(dashInst);
    }

    // 5. Real Driveable 3D Roundabouts (Rotundas!)
    for (const rbDef of this.route.roundabouts) {
      const cz = rbDef.centerZ;
      const innerR = rbDef.innerRadius;
      const outerR = rbDef.outerRadius;

      // Circular asphalt plaza deck (covers whole roundabout smoothly)
      const rbAsphalt = new THREE.Mesh(new THREE.CircleGeometry(outerR + 0.2, 48), crossRoadMat);
      rbAsphalt.rotation.x = -Math.PI / 2;
      rbAsphalt.position.set(0, 0.016, cz);
      rbAsphalt.receiveShadow = true;
      this.worldGroup.add(rbAsphalt);

      // East & West connecting avenue arms extending all the way to the Parallel Ring Boulevards (±SIDE_AVE_X)
      const ewArmLen = SIDE_AVE_X * 2 + SIDE_AVE_WIDTH;
      const ewArm = new THREE.Mesh(new THREE.PlaneGeometry(ewArmLen, 10.4), crossRoadMat);
      ewArm.rotation.x = -Math.PI / 2;
      ewArm.position.set(0, 0.013, cz);
      ewArm.receiveShadow = true;
      this.worldGroup.add(ewArm);

      this.sideRoads.push({
        z: cz,
        minX: -(SIDE_AVE_X + SIDE_AVE_WIDTH / 2),
        maxX: SIDE_AVE_X + SIDE_AVE_WIDTH / 2,
        halfWidth: 5.2,
      });

      // Dashed white center markings & sidewalks along East & West arms up to the Ring Boulevards
      const armSegLen = SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - outerR;
      const armSegMid = outerR + armSegLen / 2;
      for (const side of [-1, 1]) {
        for (let x = outerR + 4; x < SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 2; x += 7.5) {
          const d = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.18), whiteLineMat);
          d.rotation.x = -Math.PI / 2;
          d.position.set(side * x, 0.024, cz);
          this.worldGroup.add(d);
        }
        if (armSegLen > 2) {
          for (const zSide of [-1, 1]) {
            const armCurb = new THREE.Mesh(new THREE.BoxGeometry(armSegLen, 0.16, 0.32), curbMat);
            armCurb.position.set(side * armSegMid, 0.08, cz + zSide * 5.36);
            const armSw = new THREE.Mesh(new THREE.BoxGeometry(armSegLen, 0.14, 2.6), sidewalkMat);
            armSw.position.set(side * armSegMid, 0.07, cz + zSide * 6.82);
            this.worldGroup.add(armCurb, armSw);
          }
        }
      }

      // Outer circular granite curb segments around the 4 quadrants (leaving openings for N/S/E/W arms!)
      const quadAngles = [
        { start: 0.36, len: Math.PI / 2 - 0.72 },
        { start: Math.PI / 2 + 0.36, len: Math.PI / 2 - 0.72 },
        { start: Math.PI + 0.36, len: Math.PI / 2 - 0.72 },
        { start: (3 * Math.PI) / 2 + 0.36, len: Math.PI / 2 - 0.72 },
      ];
      for (const q of quadAngles) {
        // Outer white edge line arc
        const edgeArc = new THREE.Mesh(
          new THREE.RingGeometry(outerR - 0.25, outerR, 20, 1, q.start, q.len),
          whiteLineMat
        );
        edgeArc.rotation.x = -Math.PI / 2;
        edgeArc.position.set(0, 0.025, cz);
        this.worldGroup.add(edgeArc);

        // Outer raised curb border ring
        const outerSw = new THREE.Mesh(
          new THREE.RingGeometry(outerR, outerR + 3.2, 20, 1, q.start, q.len),
          sidewalkMat
        );
        outerSw.rotation.x = -Math.PI / 2;
        outerSw.position.set(0, 0.12, cz);
        this.worldGroup.add(outerSw);
      }

      // Concentric dashed white lane-divider ring inside the roundabout (separating inner & outer circulating lanes!)
      const midLaneR = (innerR + outerR) / 2;
      for (let i = 0; i < 20; i++) {
        const a0 = (i * Math.PI * 2) / 20;
        const dashArc = new THREE.Mesh(
          new THREE.RingGeometry(midLaneR - 0.09, midLaneR + 0.09, 6, 1, a0, Math.PI / 18),
          whiteLineMat
        );
        dashArc.rotation.x = -Math.PI / 2;
        dashArc.position.set(0, 0.026, cz);
        this.worldGroup.add(dashArc);
      }

      // White Shark-Tooth Yield Line ("Dentes de Tubarão") at South entry right lane!
      const yieldStrip = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), yieldTrianglesMat);
      yieldStrip.rotation.x = -Math.PI / 2;
      yieldStrip.position.set(RIGHT_LANE_X, 0.028, cz + outerR + 0.5);
      this.worldGroup.add(yieldStrip);

      // Composite 10-part Central Island Landmark with granite curb, turf, bronze compass sculpture & D4 signs!
      const island = buildRoundaboutIsland(innerR, this.textures);
      island.position.set(0, 0, cz);
      this.worldGroup.add(island);

      this.roundabouts.push({
        ...rbDef,
        entered: false,
        wentRightSide: false,
        wentWrongWay: false,
        yieldedToCirculating: false,
        cutOffCirculating: false,
        signaledExit: false,
        speedViolated: false,
        stoppedIllegally: false,
        illegalStopTimer: 0,
        evaluated: false,
      });
    }

    // 6. Entroncamentos (T-Junctions) & Unsignalized Crossroads with Yield
    for (const jnDef of this.route.junctions) {
      const jz = jnDef.z;
      const roadW = jnDef.kind === 'crossroad_yield' ? 11.4 : 10.0;

      if (jnDef.kind === 'crossroad_yield') {
        // Full 4-way crossroad street connecting to both East & West Ring Boulevards
        const fullSpan = SIDE_AVE_X * 2 + SIDE_AVE_WIDTH;
        const crossStreet = new THREE.Mesh(new THREE.PlaneGeometry(fullSpan, roadW), crossRoadMat);
        crossStreet.rotation.x = -Math.PI / 2;
        crossStreet.position.set(0, 0.015, jz);
        crossStreet.receiveShadow = true;
        this.worldGroup.add(crossStreet);

        this.sideRoads.push({
          z: jz,
          minX: -(SIDE_AVE_X + SIDE_AVE_WIDTH / 2),
          maxX: SIDE_AVE_X + SIDE_AVE_WIDTH / 2,
          halfWidth: roadW / 2,
        });

        const armSpan = SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - this.roadWidth / 2;
        const armMid = this.roadWidth / 2 + armSpan / 2;
        for (const side of [-1, 1]) {
          for (const zSide of [-1, 1]) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.16, 0.32), curbMat);
            c.position.set(side * armMid, 0.08, jz + zSide * (roadW / 2 + 0.16));
            const s = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.14, 2.6), sidewalkMat);
            s.position.set(side * armMid, 0.07, jz + zSide * (roadW / 2 + 1.6));
            this.worldGroup.add(c, s);
          }
          for (let x = 9; x < SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 2; x += 7) {
            const d = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.18), whiteLineMat);
            d.rotation.x = -Math.PI / 2;
            d.position.set(side * x, 0.024, jz);
            this.worldGroup.add(d);
          }
        }

        // Shark-tooth yield triangles before player enters crossroad
        const yieldPad = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.05), yieldTrianglesMat);
        yieldPad.rotation.x = -Math.PI / 2;
        yieldPad.position.set(RIGHT_LANE_X, 0.028, jz + roadW / 2 + 1.1);
        this.worldGroup.add(yieldPad);
      } else {
        // Authentic 3-Way Entroncamento extending all the way to the East (+64) or West (-64) Ring Boulevard!
        const sideDir = jnDef.kind === 't_right' ? 1 : -1;
        const armLen = SIDE_AVE_X + SIDE_AVE_WIDTH / 2 - this.roadWidth / 2 + 1.5;
        const armAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(armLen, roadW), crossRoadMat);
        armAsphalt.rotation.x = -Math.PI / 2;
        armAsphalt.position.set(sideDir * (this.roadWidth / 2 + armLen / 2 - 1.0), 0.015, jz);
        armAsphalt.receiveShadow = true;
        this.worldGroup.add(armAsphalt);

        this.sideRoads.push({
          z: jz,
          minX: sideDir === 1 ? -2.0 : -(SIDE_AVE_X + SIDE_AVE_WIDTH / 2),
          maxX: sideDir === 1 ? SIDE_AVE_X + SIDE_AVE_WIDTH / 2 : 2.0,
          halfWidth: roadW / 2,
        });

        const curbLen = SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - this.roadWidth / 2;
        const curbMid = this.roadWidth / 2 + curbLen / 2;
        for (const zSide of [-1, 1]) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(curbLen, 0.16, 0.32), curbMat);
          c.position.set(sideDir * curbMid, 0.08, jz + zSide * (roadW / 2 + 0.16));
          const s = new THREE.Mesh(new THREE.BoxGeometry(curbLen, 0.14, 2.6), sidewalkMat);
          s.position.set(sideDir * curbMid, 0.07, jz + zSide * (roadW / 2 + 1.6));
          this.worldGroup.add(c, s);
        }

        // Dashed center line down the side street
        for (let dist = 8; dist < curbLen - 1; dist += 6.8) {
          const d = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.18), whiteLineMat);
          d.rotation.x = -Math.PI / 2;
          d.position.set(sideDir * (this.roadWidth / 2 + dist), 0.024, jz);
          this.worldGroup.add(d);
        }

        // Dashed edge line across the junction mouth
        for (let zOff = -3.8; zOff <= 3.8; zOff += 1.9) {
          const mouthDash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 1.0), whiteLineMat);
          mouthDash.rotation.x = -Math.PI / 2;
          mouthDash.position.set(sideDir * (this.roadWidth / 2 - 0.1), 0.026, jz + zOff);
          this.worldGroup.add(mouthDash);
        }
      }

      this.junctions.push({
        ...jnDef,
        evaluated: false,
        yieldedCleanly: false,
        approachingCarTriggered: false,
      });
    }

    // 7. Road Signs (Composite 5-part models)
    for (const s of this.route.signs) {
      const addSignAt = (sideMul: 1 | -1) => {
        const signObj = buildRoadSign(s.type, this.textures);
        signObj.position.set(sideMul * (activeRoadW / 2 + 1.05), 0.14, s.z);
        signObj.rotation.y = sideMul === 1 ? -0.1 : 0.1;
        this.worldGroup.add(signObj);
      };
      if (s.side === 'right' || s.side === 'both') addSignAt(1);
      if (s.side === 'left' || s.side === 'both') addSignAt(-1);
    }

    // 8. Multi-Pedestrian Realistic Crosswalks + Zebra Stripes spanning full road width
    const zebraGeo = new THREE.PlaneGeometry(0.58, 3.8);
    zebraGeo.rotateX(-Math.PI / 2);
    const jacketColors = [0xdc2626, 0x2563eb, 0xd97706, 0x059669, 0x7c3aed, 0x0f766e];
    const halfW = activeRoadW / 2;

    this.route.crosswalks.forEach((cwDef, i) => {
      for (let x = -(halfW - 0.9); x <= halfW - 0.85; x += 1.12) {
        const stripe = new THREE.Mesh(zebraGeo, whiteLineMat);
        stripe.position.set(x, 0.024, cwDef.z);
        this.worldGroup.add(stripe);
      }

      const yieldBar = new THREE.Mesh(new THREE.PlaneGeometry(halfW - 0.5, 0.35), whiteLineMat);
      yieldBar.rotation.x = -Math.PI / 2;
      yieldBar.position.set(halfW / 2, 0.024, cwDef.z + 3.4);
      this.worldGroup.add(yieldBar);

      // Build 3 realistic pedestrians per crosswalk:
      // 0: starts crossing from right curb when car approaches
      // 1: waits at right curb until driver slows/stops near yield line, then crosses
      // 2: waits at opposite left curb and crosses left->right when driver yields
      const pedestrians: CrosswalkPedestrianActor[] = [];
      const pedSpecs: Array<{
        homeX: number;
        homeZ: number;
        dir: 1 | -1;
        speed: number;
        waitsForYield: boolean;
        departDirZ: 1 | -1;
      }> = [
        {
          homeX: halfW + 0.85,
          homeZ: cwDef.z + 0.35,
          dir: -1,
          speed: cwDef.pedestrianSpeed,
          waitsForYield: false,
          departDirZ: i % 2 === 0 ? -1 : 1,
        },
        {
          homeX: halfW + 1.05,
          homeZ: cwDef.z - 1.15,
          dir: -1,
          speed: Math.max(1.35, cwDef.pedestrianSpeed * 0.92),
          waitsForYield: true,
          departDirZ: i % 2 === 0 ? 1 : -1,
        },
        {
          homeX: -(halfW + 0.95),
          homeZ: cwDef.z + 1.05,
          dir: 1,
          speed: Math.max(1.4, cwDef.pedestrianSpeed * 0.96),
          waitsForYield: true,
          departDirZ: i % 2 === 0 ? -1 : 1,
        },
      ];

      pedSpecs.forEach((ps, pIdx) => {
        const rig = buildPedestrian(this.textures, jacketColors[(i * 3 + pIdx) % jacketColors.length]);
        rig.root.position.set(ps.homeX, 0.14, ps.homeZ);
        rig.root.rotation.y = ps.dir < 0 ? -Math.PI / 2 : Math.PI / 2;
        this.worldGroup.add(rig.root);
        pedestrians.push({
          rig,
          x: ps.homeX,
          z: ps.homeZ,
          homeX: ps.homeX,
          homeZ: ps.homeZ,
          dir: ps.dir,
          speed: ps.speed,
          state: 'waiting',
          walkPhase: pIdx * 1.1,
          departDirZ: ps.departDirZ,
          targetSidewalkX: ps.dir < 0 ? -(halfW + 1.75) : halfW + 1.75,
          waitsForYield: ps.waitsForYield,
        });
      });

      this.crosswalks.push({
        ...cwDef,
        pedestrianActive: false,
        pedestrianX: halfW + 0.85,
        pedestrianWaiting: true,
        pedestrianCrossed: false,
        evaluated: false,
        yieldedCleanly: false,
        ped: pedestrians[0].rig,
        walkPhase: 0,
        pedestrians,
      });
    });

    // 9. Signalized 4-Way Crossroads (Semáforos)
    const stopBarGeo = new THREE.PlaneGeometry(4.4, 0.45);
    stopBarGeo.rotateX(-Math.PI / 2);

    for (const tlDef of this.route.trafficLights) {
      const cz = tlDef.gantryZ - 6.5;
      const fullSpan = SIDE_AVE_X * 2 + SIDE_AVE_WIDTH;
      const crossAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(fullSpan, 12.6), crossRoadMat);
      crossAsphalt.rotation.x = -Math.PI / 2;
      crossAsphalt.position.set(0, 0.015, cz);
      crossAsphalt.receiveShadow = true;
      this.worldGroup.add(crossAsphalt);

      this.sideRoads.push({
        z: cz,
        minX: -(SIDE_AVE_X + SIDE_AVE_WIDTH / 2),
        maxX: SIDE_AVE_X + SIDE_AVE_WIDTH / 2,
        halfWidth: 6.3,
      });

      const armSpan = SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - this.roadWidth / 2;
      const armMid = this.roadWidth / 2 + armSpan / 2;
      for (const side of [-1, 1]) {
        for (const zSide of [-1, 1]) {
          const c = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.16, 0.32), curbMat);
          c.position.set(side * armMid, 0.08, cz + zSide * 6.46);
          const s = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.14, 2.6), sidewalkMat);
          s.position.set(side * armMid, 0.07, cz + zSide * 7.9);
          this.worldGroup.add(c, s);
        }
        for (let x = 9; x < SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 2; x += 7) {
          const d = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.18), whiteLineMat);
          d.rotation.x = -Math.PI / 2;
          d.position.set(side * x, 0.024, cz);
          this.worldGroup.add(d);
        }
      }

      const stopBar = new THREE.Mesh(stopBarGeo, whiteLineMat);
      stopBar.position.set(RIGHT_LANE_X, 0.026, tlDef.z);
      this.worldGroup.add(stopBar);

      for (let x = -3.9; x <= 3.91; x += 1.12) {
        const zStripe = new THREE.Mesh(zebraGeo, whiteLineMat);
        zStripe.position.set(x, 0.025, tlDef.z - 2.6);
        this.worldGroup.add(zStripe);
      }

      const rig = buildTrafficLightGantry();
      rig.root.position.set(this.roadWidth / 2 + 0.7, 0.14, tlDef.gantryZ);
      this.worldGroup.add(rig.root);

      this.trafficLights.push({
        ...tlDef,
        triggeredApproach: false,
        state: 'green',
        stateTimer: tlDef.cycleOffset,
        evaluated: false,
        waitedCleanly: false,
        rig,
      });
    }

    // 10. STOP 4-Way Crossroads + Asphalt "STOP" Stencil
    const stopStencilMat = new THREE.MeshStandardMaterial({
      map: this.textures.stopStencilMap,
      transparent: true,
      roughness: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    for (const stDef of this.route.stops) {
      if (stDef.hasCrossRoad) {
        const cz = stDef.z - 6.8;
        const fullSpan = SIDE_AVE_X * 2 + SIDE_AVE_WIDTH;
        const crossAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(fullSpan, 11.8), crossRoadMat);
        crossAsphalt.rotation.x = -Math.PI / 2;
        crossAsphalt.position.set(0, 0.015, cz);
        crossAsphalt.receiveShadow = true;
        this.worldGroup.add(crossAsphalt);

        this.sideRoads.push({
          z: cz,
          minX: -(SIDE_AVE_X + SIDE_AVE_WIDTH / 2),
          maxX: SIDE_AVE_X + SIDE_AVE_WIDTH / 2,
          halfWidth: 5.9,
        });

        const armSpan = SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - this.roadWidth / 2;
        const armMid = this.roadWidth / 2 + armSpan / 2;
        for (const side of [-1, 1]) {
          for (const zSide of [-1, 1]) {
            const c = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.16, 0.32), curbMat);
            c.position.set(side * armMid, 0.08, cz + zSide * 6.06);
            const s = new THREE.Mesh(new THREE.BoxGeometry(armSpan, 0.14, 2.6), sidewalkMat);
            s.position.set(side * armMid, 0.07, cz + zSide * 7.5);
            this.worldGroup.add(c, s);
          }
          for (let x = 9; x < SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 2; x += 7) {
            const d = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.18), whiteLineMat);
            d.rotation.x = -Math.PI / 2;
            d.position.set(side * x, 0.024, cz);
            this.worldGroup.add(d);
          }
        }
      }

      const stencil = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.4), stopStencilMat);
      stencil.rotation.x = -Math.PI / 2;
      stencil.position.set(RIGHT_LANE_X, 0.028, stDef.z + 2.5);
      this.worldGroup.add(stencil);

      this.stops.push({
        ...stDef,
        evaluated: false,
        stoppedDuration: 0,
      });
    }

    // 11. Roadworks Zones (Reflective Cones + Flashing Hazard Barriers)
    for (const rwDef of this.route.roadworks) {
      this.roadworks.push({
        ...rwDef,
        conesHit: new Set(),
        evaluated: false,
      });

      let idx = 0;
      for (let z = rwDef.startZ; z >= rwDef.endZ; z -= 9.5) {
        const taper =
          z > rwDef.startZ - 24
            ? (rwDef.startZ - z) / 24
            : z < rwDef.endZ + 20
              ? (z - rwDef.endZ) / 20
              : 1;
        const xPos = 4.65 - taper * 1.15;
        const cone = buildTrafficCone();
        cone.position.set(xPos, 0, z);
        this.worldGroup.add(cone);
        this.cones.push({ mesh: cone, x: xPos, z, hit: false, zoneId: rwDef.id, idx });
        idx++;
      }

      for (const bz of [rwDef.startZ - 14, (rwDef.startZ + rwDef.endZ) / 2, rwDef.endZ + 12]) {
        const { group, beaconMat } = buildRoadworkBarrier();
        group.position.set(4.55, 0, bz);
        group.rotation.y = 0.22;
        this.worldGroup.add(group);
        this.beaconMats.push(beaconMat);
      }
    }

    // 11b. Dedicated Recessed Parallel Parking Lay-By Bays (Assistente de Estacionamento Practice Zones)
    const laybyAsphaltMat = new THREE.MeshStandardMaterial({
      color: 0x2d3440,
      roughness: 0.88,
      metalness: 0.04,
    });
    const laybyLineMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const laybyStencilMat = new THREE.MeshStandardMaterial({
      map: this.textures.parkingStencilMap,
      transparent: true,
      roughness: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const bollardPostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
    const bollardBandMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });

    for (const pz of this.route.parkingZones) {
      if (pz.style !== 'parallel_layby') continue;
      const pocketOuterX = pz.bayCenterX + pz.bayWidth / 2 + 0.2;
      const pocketInnerX = this.roadWidth / 2 - 0.12;
      const pocketW = pocketOuterX - pocketInnerX;
      const pocketHalfL = pz.bayLength / 2 + 5.4;

      // Tapered asphalt pocket flush with road
      const shape = new THREE.Shape();
      shape.moveTo(pocketInnerX, -pocketHalfL);
      shape.lineTo(pocketOuterX, -(pz.bayLength / 2 + 1.4));
      shape.lineTo(pocketOuterX, pz.bayLength / 2 + 1.4);
      shape.lineTo(pocketInnerX, pocketHalfL);
      shape.closePath();

      const pocketGeo = new THREE.ShapeGeometry(shape);
      pocketGeo.rotateX(Math.PI / 2);
      const pocketMesh = new THREE.Mesh(pocketGeo, laybyAsphaltMat);
      pocketMesh.position.set(0, 0.016, pz.centerZ);
      pocketMesh.receiveShadow = true;
      this.worldGroup.add(pocketMesh);

      // Rear concrete curb & recessed sidewalk behind bay
      const backCurb = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.16, pz.bayLength + 3.0),
        curbMat
      );
      backCurb.position.set(pocketOuterX + 0.13, 0.08, pz.centerZ);
      backCurb.receiveShadow = true;
      this.worldGroup.add(backCurb);

      const backWalk = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.15, pz.bayLength + 11.2),
        sidewalkMat
      );
      backWalk.position.set(pocketOuterX + 1.56, 0.075, pz.centerZ);
      backWalk.receiveShadow = true;
      this.worldGroup.add(backWalk);

      // Painted white legal parking box lines (front, back, inner road-side dashed/solid edge)
      const frontLine = new THREE.Mesh(new THREE.PlaneGeometry(pz.bayWidth, 0.14), laybyLineMat);
      frontLine.rotation.x = -Math.PI / 2;
      frontLine.position.set(pz.bayCenterX, 0.028, pz.centerZ - pz.bayLength / 2);

      const rearLine = new THREE.Mesh(new THREE.PlaneGeometry(pz.bayWidth, 0.14), laybyLineMat);
      rearLine.rotation.x = -Math.PI / 2;
      rearLine.position.set(pz.bayCenterX, 0.028, pz.centerZ + pz.bayLength / 2);

      const leftBayEdge = new THREE.Mesh(new THREE.PlaneGeometry(0.14, pz.bayLength), laybyLineMat);
      leftBayEdge.rotation.x = -Math.PI / 2;
      leftBayEdge.position.set(pz.bayCenterX - pz.bayWidth / 2, 0.028, pz.centerZ);

      const padStencil = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(2.8, pocketW), pz.bayLength - 0.6),
        laybyStencilMat
      );
      padStencil.rotation.x = -Math.PI / 2;
      padStencil.position.set(pz.bayCenterX, 0.03, pz.centerZ);

      this.worldGroup.add(frontLine, rearLine, leftBayEdge, padStencil);

      // 2 subtle roadside reflector bollards marking bay limits on the back curb
      for (const zOff of [-pz.bayLength / 2 - 0.85, pz.bayLength / 2 + 0.85]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.82, 10), bollardPostMat);
        post.position.set(pocketOuterX + 0.45, 0.48, pz.centerZ + zOff);
        post.castShadow = true;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.12, 10), bollardBandMat);
        band.position.set(pocketOuterX + 0.45, 0.74, pz.centerZ + zOff);
        this.worldGroup.add(post, band);
      }
    }

    // 12. Finish Parking Bay & Exam Finish Gantry
    const finishZ = this.route.finishZoneZ;
    const parkMat = new THREE.MeshStandardMaterial({
      map: this.textures.parkingStencilMap,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const parkPad = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 12.0), parkMat);
    parkPad.rotation.x = -Math.PI / 2;
    parkPad.position.set(RIGHT_LANE_X + 0.25, 0.03, finishZ);
    this.worldGroup.add(parkPad);

    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    });
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.8, 0.45), gantryMat);
      col.position.set(side * (this.roadWidth / 2 + 1.0), 2.9, finishZ - 7);
      col.castShadow = true;
      this.worldGroup.add(col);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(this.roadWidth + 2.5, 0.85, 0.55), gantryMat);
    crossBeam.position.set(0, 5.8, finishZ - 7);
    const beamStrip = new THREE.Mesh(new THREE.BoxGeometry(this.roadWidth + 1.8, 0.14, 0.58), accentMat);
    beamStrip.position.set(0, 5.5, finishZ - 7);
    this.worldGroup.add(crossBeam, beamStrip);

    // 12b. Parallel East (+64) & West (-64) Continuous Ring Boulevards extending smoothly into the horizon
    const ringLen = totalRoadLen;
    const ringCenterZ = roadCenterZ;
    const sideAveGeo = new THREE.PlaneGeometry(SIDE_AVE_WIDTH, ringLen);
    sideAveGeo.rotateX(-Math.PI / 2);
    const sideDashGeo = new THREE.PlaneGeometry(0.18, 3.2);
    sideDashGeo.rotateX(-Math.PI / 2);
    const sideDashPositions: Array<{ x: number; z: number }> = [];

    for (const side of [-1, 1] as const) {
      const aveX = side * SIDE_AVE_X;
      const aveMesh = new THREE.Mesh(sideAveGeo, crossRoadMat);
      aveMesh.position.set(aveX, 0.011, ringCenterZ);
      aveMesh.receiveShadow = true;
      this.worldGroup.add(aveMesh);

      // Outer curb & sidewalk along outer side of each Ring Boulevard
      const outerCurb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, ringLen), curbMat);
      outerCurb.position.set(aveX + side * (SIDE_AVE_WIDTH / 2 + 0.16), 0.08, ringCenterZ);
      const outerSw = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, ringLen), sidewalkMat);
      outerSw.position.set(aveX + side * (SIDE_AVE_WIDTH / 2 + 1.65), 0.07, ringCenterZ);
      this.worldGroup.add(outerCurb, outerSw);

      for (let z = roadStartZ - 12; z > roadEndZ + 12; z -= 8.5) {
        const atCross = this.sideRoads.some(
          (sr) =>
            Math.abs(z - sr.z) < sr.halfWidth + 2 &&
            ((side === 1 && sr.maxX > SIDE_AVE_X - 10) || (side === -1 && sr.minX < -SIDE_AVE_X + 10))
        );
        if (!atCross) sideDashPositions.push({ x: aveX, z });
      }
    }

    if (sideDashPositions.length > 0) {
      const sideDashInst = new THREE.InstancedMesh(sideDashGeo, whiteLineMat, sideDashPositions.length);
      sideDashPositions.forEach((p, idx) => {
        _dummy.position.set(p.x, 0.022, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        sideDashInst.setMatrixAt(idx, _dummy.matrix);
      });
      sideDashInst.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(sideDashInst);
    }

    // 13. Roadside Environment (respecting roundabout/junction clearances!)
    this.populateRoadsideEnvironment(routeLen);

    // 14. AI Traffic Vehicles (main road, circulating inside roundabouts, and emerging from junctions!)
    this.spawnAiTraffic();
  }

  private populateRoadsideEnvironment(routeLen: number): void {
    const isClearOfJunction = (z: number, side: -1 | 1, radiusPad = 15) => {
      for (const rb of this.route.roundabouts) {
        if (Math.abs(z - rb.centerZ) < rb.outerRadius + radiusPad) return false;
      }
      for (const tl of this.route.trafficLights) {
        if (Math.abs(z - (tl.gantryZ - 6.5)) < 17) return false;
      }
      for (const st of this.route.stops) {
        if (st.hasCrossRoad && Math.abs(z - (st.z - 6.8)) < 17) return false;
      }
      for (const jn of this.route.junctions) {
        if (jn.kind === 'crossroad_yield' && Math.abs(z - jn.z) < 16) return false;
        if (jn.kind === 't_right' && side === 1 && Math.abs(z - jn.z) < 15) return false;
        if (jn.kind === 't_left' && side === -1 && Math.abs(z - jn.z) < 15) return false;
      }
      if (side === 1) {
        for (const pz of this.route.parkingZones) {
          if (pz.style === 'parallel_layby' && Math.abs(z - pz.centerZ) < pz.bayLength / 2 + 12) {
            return false;
          }
        }
      }
      return true;
    };

    const isClearOfSideArms = (x: number, z: number, padZ = 14) => {
      for (const sr of this.sideRoads) {
        if (x >= sr.minX - 10 && x <= sr.maxX + 10 && Math.abs(z - sr.z) < sr.halfWidth + padZ) {
          return false;
        }
      }
      return true;
    };

    const isHighwaySection = (z: number) => z < -1120 && z > -1810;

    // Streetlamps along Main Boulevard
    for (let z = -25; z > -routeLen - 60; z -= 42) {
      if (isHighwaySection(z)) continue;
      for (const side of [-1, 1] as const) {
        if (!isClearOfJunction(z, side, 6)) continue;
        const lamp = buildStreetLamp(side === 1 ? -1 : 1);
        lamp.position.set(side * (this.roadWidth / 2 + 1.45), 0.14, z);
        this.worldGroup.add(lamp);
      }
    }

    // Diverse Multi-Archetype Architectural Buildings (Main Boulevard + Parallel Ring Boulevards + Side Avenues)
    let seed = 8821;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const bldgMats = createUrbanBuildingMaterials(this.textures);
    const facadeMats = this.textures.buildingFacades.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          roughnessMap: this.textures.buildingFacadeRoughness,
          bumpMap: this.textures.buildingFacadeBump,
          bumpScale: 0.048,
          roughness: 1.0, // glass panes reflect cleanly (0.14) while stucco stays matte (0.88)!
          metalness: 0.08,
          envMapIntensity: 0.72,
        })
    );

    const archetypes: UrbanBuildingArchetype[] = [
      'colonial_terracotta',
      'modern_glass',
      'balcony_apartments',
      'stepped_corner',
      'townhouse_row',
      'civic_plaza',
    ];

    let archCursor = 0;
    const pickArchetype = (): UrbanBuildingArchetype => {
      const idx = (archCursor + Math.floor(rand() * 2)) % archetypes.length;
      archCursor += 1;
      return archetypes[idx];
    };

    // 1. Main Boulevard diverse buildings
    for (let z = -30; z > -routeLen - 40; z -= 31) {
      if (isHighwaySection(z)) continue;

      for (const side of [-1, 1] as const) {
        if (!isClearOfJunction(z, side, 15)) continue;
        if (rand() < 0.14) continue;
        const archetype = pickArchetype();
        const w = archetype === 'townhouse_row' ? 10 + rand() * 4 : 11 + rand() * 7.5;
        const d = archetype === 'civic_plaza' ? 18 + rand() * 6 : 13 + rand() * 9.5;
        const h =
          archetype === 'modern_glass'
            ? 15 + rand() * 14
            : archetype === 'colonial_terracotta' || archetype === 'townhouse_row'
              ? 8.5 + rand() * 6
              : 11 + rand() * 11;
        const x = side * (this.roadWidth / 2 + 5.2 + w / 2 + rand() * 2.2);
        const fMat = facadeMats[Math.floor(rand() * facadeMats.length)];
        const bldg = buildUrbanBuilding(archetype, w, h, d, fMat, side === 1 ? -1 : 1, rand, bldgMats);
        bldg.position.set(x, 0, z);
        this.worldGroup.add(bldg);
        this.buildingColliders.push({
          minX: x - w / 2 - 0.5,
          maxX: x + w / 2 + 0.5,
          minZ: z - d / 2 - 0.5,
          maxZ: z + d / 2 + 0.5,
        });
      }
    }

    // 2. Parallel East (+64) & West (-64) Ring Boulevards: Complete Urban Infrastructure (buildings, lamps, crosswalks, signs!)
    const whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.52,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const ringZebraGeo = new THREE.PlaneGeometry(0.58, 3.6);
    ringZebraGeo.rotateX(-Math.PI / 2);
    const sideDashGeo = new THREE.PlaneGeometry(3.2, 0.18);
    sideDashGeo.rotateX(-Math.PI / 2);
    const stopBarXGeo = new THREE.PlaneGeometry(0.45, 4.4);
    stopBarXGeo.rotateX(-Math.PI / 2);

    const urbanSpeedSign = speedToSignType(this.country.speeds.urbanDL);

    for (const side of [-1, 1] as const) {
      const aveX = side * SIDE_AVE_X;

      // Diverse buildings along the outer flank of each Ring Boulevard
      for (let z = -22; z > -routeLen - 35; z -= 38) {
        if (isHighwaySection(z)) continue;
        if (rand() < 0.16) continue;
        const archetype = pickArchetype();
        const w = 11 + rand() * 7;
        const d = 14 + rand() * 9;
        const h = archetype === 'modern_glass' ? 14 + rand() * 11 : 9 + rand() * 10;
        const fMat = facadeMats[Math.floor(rand() * facadeMats.length)];
        const bldg = buildUrbanBuilding(archetype, w, h, d, fMat, side === 1 ? -1 : 1, rand, bldgMats);
        const bx = aveX + side * (SIDE_AVE_WIDTH / 2 + 5.2 + w / 2 + rand() * 2.0);
        bldg.position.set(bx, 0, z);
        this.worldGroup.add(bldg);
        this.buildingColliders.push({
          minX: bx - w / 2 - 0.5,
          maxX: bx + w / 2 + 0.5,
          minZ: z - d / 2 - 0.5,
          maxZ: z + d / 2 + 0.5,
        });
      }

      // Inner-block buildings between Main Boulevard and Ring Boulevard (creating realistic city blocks!)
      for (let z = -42; z > -routeLen - 25; z -= 48) {
        if (isHighwaySection(z)) continue;
        const blockX = side * 36.5;
        if (!isClearOfSideArms(blockX, z, 15)) continue;
        if (rand() < 0.25) continue;
        const archetype = pickArchetype();
        const w = 12 + rand() * 6;
        const d = 14 + rand() * 8;
        const h = 9 + rand() * 11;
        const fMat = facadeMats[Math.floor(rand() * facadeMats.length)];
        const bldg = buildUrbanBuilding(archetype, w, h, d, fMat, side === 1 ? 1 : -1, rand, bldgMats);
        bldg.position.set(blockX, 0, z);
        this.worldGroup.add(bldg);
        this.buildingColliders.push({
          minX: blockX - w / 2 - 0.5,
          maxX: blockX + w / 2 + 0.5,
          minZ: z - d / 2 - 0.5,
          maxZ: z + d / 2 + 0.5,
        });
      }

      // Streetlamps along Ring Boulevards
      for (let z = -15; z > -routeLen - 40; z -= 48) {
        if (isHighwaySection(z)) continue;
        const lamp = buildStreetLamp(side === 1 ? -1 : 1);
        lamp.position.set(aveX + side * (SIDE_AVE_WIDTH / 2 + 1.3), 0.14, z);
        this.worldGroup.add(lamp);
      }

      // Road signs & painted crosswalks along Ring Boulevards
      for (let z = -140; z > -routeLen + 40; z -= 260) {
        if (isHighwaySection(z) || !isClearOfSideArms(aveX, z, 12)) continue;

        // Zebra crosswalk across the Ring Boulevard
        for (let ox = -3.8; ox <= 3.81; ox += 1.12) {
          const stripe = new THREE.Mesh(ringZebraGeo, whiteLineMat);
          stripe.position.set(aveX + ox, 0.024, z);
          this.worldGroup.add(stripe);
        }

        // Crosswalk sign on both directions of the Ring Boulevard
        const cwSignN = buildRoadSign('PEDESTRIAN_CROSSING', this.textures);
        cwSignN.position.set(aveX + SIDE_AVE_WIDTH / 2 + 1.0, 0.14, z + 10);
        cwSignN.rotation.y = -0.08;
        this.worldGroup.add(cwSignN);
        this.sideSigns.push({
          x: aveX + RIGHT_LANE_X,
          z: z + 10,
          type: 'PEDESTRIAN_CROSSING',
          label: 'Passadeira na Avenida Paralela',
        });

        // Urban speed limit sign on Ring Boulevard
        const spdSign = buildRoadSign(urbanSpeedSign, this.textures);
        spdSign.position.set(aveX + SIDE_AVE_WIDTH / 2 + 1.0, 0.14, z + 45);
        spdSign.rotation.y = -0.08;
        this.worldGroup.add(spdSign);
        this.sideSigns.push({
          x: aveX + RIGHT_LANE_X,
          z: z + 45,
          type: urbanSpeedSign,
          label: `Limite ${this.country.speeds.urbanDL} km/h · Avenida Paralela`,
        });
      }
    }

    // 3. Connecting East/West Side Avenues: Dashed center lines, lamps, speed signs & evaluated STOP intersections!
    const sideArmDashPositions: Array<{ x: number; z: number }> = [];
    this.sideRoads.forEach((sr, srIdx) => {
      const hasEast = sr.maxX > 20;
      const hasWest = sr.minX < -20;

      const populateArm = (armDir: 1 | -1) => {
        const startAbs = this.isInsideAnyRoundaboutZ(sr.z, 3) ? 18 : 11;
        const endAbs = SIDE_AVE_X - 9;

        for (let ax = startAbs + 3; ax < endAbs - 3; ax += 8.2) {
          sideArmDashPositions.push({ x: armDir * ax, z: sr.z });
        }

        // Streetlamps along the connecting avenue
        for (const lx of [24, 44]) {
          if (lx < endAbs) {
            const lamp = buildStreetLamp(1);
            lamp.position.set(armDir * lx, 0.14, sr.z - sr.halfWidth - 1.2);
            lamp.rotation.y = Math.PI / 2;
            this.worldGroup.add(lamp);
          }
        }

        // Speed Limit sign right after turning onto this side avenue (visible immediately when turning!)
        const entrySignX = armDir * Math.max(startAbs + 4, 17);
        const entrySignZ = sr.z + armDir * (sr.halfWidth + 1.05);
        const entrySpeedSign = buildRoadSign(urbanSpeedSign, this.textures);
        entrySpeedSign.position.set(entrySignX, 0.14, entrySignZ);
        entrySpeedSign.rotation.y = armDir === 1 ? -Math.PI / 2 : Math.PI / 2;
        this.worldGroup.add(entrySpeedSign);
        this.sideSigns.push({
          x: entrySignX,
          z: sr.z + armDir * 2.3,
          type: urbanSpeedSign,
          label: `Limite ${this.country.speeds.urbanDL} km/h · Rua Lateral`,
        });

        // STOP sign + painted transverse line where side avenue meets the Parallel Ring Boulevard!
        const ringStopX = armDir * (SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 2.6);
        const stopLine = new THREE.Mesh(stopBarXGeo, whiteLineMat);
        stopLine.position.set(ringStopX, 0.025, sr.z + armDir * 2.35);
        this.worldGroup.add(stopLine);

        const stopSign = buildRoadSign('STOP', this.textures);
        stopSign.position.set(ringStopX, 0.14, sr.z + armDir * (sr.halfWidth + 1.1));
        stopSign.rotation.y = armDir === 1 ? -Math.PI / 2 : Math.PI / 2;
        this.worldGroup.add(stopSign);

        this.sideSigns.push({
          x: ringStopX,
          z: sr.z + armDir * 2.35,
          type: 'STOP',
          label: `STOP · Cruzamento Avenida Paralela ${armDir === 1 ? 'Este' : 'Oeste'}`,
        });

        this.sideStops.push({
          id: `side-stop-${srIdx}-${armDir === 1 ? 'east' : 'west'}`,
          x: ringStopX,
          z: sr.z + armDir * 2.35,
          axis: 'x',
          dir: armDir,
          label: `Entroncamento da Avenida Paralela ${armDir === 1 ? 'Este' : 'Oeste'}`,
          evaluated: false,
          stoppedDuration: 0,
        });
      };

      if (hasEast) populateArm(1);
      if (hasWest) populateArm(-1);
    });

    if (sideArmDashPositions.length > 0) {
      const armDashInst = new THREE.InstancedMesh(sideDashGeo, whiteLineMat, sideArmDashPositions.length);
      sideArmDashPositions.forEach((p, idx) => {
        _dummy.position.set(p.x, 0.023, p.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        armDashInst.setMatrixAt(idx, _dummy.matrix);
      });
      armDashInst.instanceMatrix.needsUpdate = true;
      armDashInst.computeBoundingSphere();
      this.worldGroup.add(armDashInst);
    }

    // Realistic Instanced Multi-Species Trees (Broadleaf Street Trees + Lusophone Coastal Palms + Grounded Soil Planters!)
    const broadleafPositions: Array<{ x: number; z: number; scale: number; onSidewalk: boolean }> = [];
    const palmPositions: Array<{ x: number; z: number; scale: number; onSidewalk: boolean }> = [];

    const pushTree = (x: number, z: number, scale: number, onSidewalk: boolean, allowPalm: boolean) => {
      if (allowPalm && rand() < 0.28) {
        palmPositions.push({ x, z, scale: scale * (0.94 + rand() * 0.24), onSidewalk });
      } else {
        broadleafPositions.push({ x, z, scale, onSidewalk });
      }
    };

    for (let z = 30; z > -routeLen - 160; z -= 14) {
      const hw = isHighwaySection(z);
      for (const side of [-1, 1] as const) {
        if (!isClearOfJunction(z, side, 8)) continue;
        if (hw) {
          pushTree(
            side * (this.roadWidth / 2 + 5.8 + rand() * 5.0),
            z + (rand() - 0.5) * 6,
            0.9 + rand() * 0.42,
            false,
            false
          );
          if (rand() > 0.35) {
            pushTree(
              side * (this.roadWidth / 2 + 13 + rand() * 14),
              z + (rand() - 0.5) * 8,
              1.0 + rand() * 0.5,
              false,
              false
            );
          }
        } else if (rand() > 0.3) {
          pushTree(
            side * (this.roadWidth / 2 + 3.0),
            z + (rand() - 0.5) * 3.5,
            0.84 + rand() * 0.28,
            true,
            true
          );
        }
      }
    }

    // Add boulevard trees & palms along East & West Ring Boulevards
    for (let z = 10; z > -routeLen - 40; z -= 22) {
      if (isHighwaySection(z)) continue;
      for (const side of [-1, 1] as const) {
        const aveX = side * SIDE_AVE_X;
        if (rand() > 0.24) {
          pushTree(
            aveX + side * (SIDE_AVE_WIDTH / 2 + 2.65),
            z + (rand() - 0.5) * 4,
            0.86 + rand() * 0.32,
            true,
            true
          );
        }
        const innerX = aveX - side * (SIDE_AVE_WIDTH / 2 + 2.9);
        if (isClearOfSideArms(innerX, z, 9) && rand() > 0.36) {
          pushTree(
            innerX,
            z + (rand() - 0.5) * 4,
            0.82 + rand() * 0.3,
            false,
            true
          );
        }
      }
    }

    const barkMat = new THREE.MeshStandardMaterial({
      map: this.textures.barkMap,
      bumpMap: this.textures.barkBump,
      bumpScale: 0.09,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    // Subtle flexible trunk sway matching canopy phase so crowns & trunks stay naturally bonded
    this.applyWindSway(barkMat, 0.14, 1.35, 1.2, 6.2, 0.0);

    // 4a. Broadleaf Trees (forked branches + 26 volumetric bent-normal alpha-cutout leaf clusters with lively wind!)
    if (broadleafPositions.length > 0) {
      const { trunkGeo, canopyGeo } = createBroadleafTreeGeometries();
      const leafMat = new THREE.MeshStandardMaterial({
        map: this.textures.foliageClusterMap,
        bumpMap: this.textures.foliageClusterBump,
        bumpScale: 0.05,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.26,
        color: 0xffffff,
      });
      this.applyWindSway(leafMat, 0.26, 1.35, 1.6, 6.5, 0.055);

      const count = broadleafPositions.length;
      const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, count);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, leafMat, count);
      trunkInst.castShadow = true;
      trunkInst.receiveShadow = true;
      canopyInst.castShadow = true;
      canopyInst.receiveShadow = true;

      // Subtle authentic species foliage tints (deep oak, Mediterranean olive, warm cypress, lush plane tree)
      const leafTintPalette = [
        0xe8f0df, // rich natural forest leaf
        0xd9e8c8, // olive-tinted lush crown
        0xd0e2d0, // cool evergreen emerald
        0xf2ebd4, // sunlit golden-green canopy
        0xc6d8bc, // deep shaded Mediterranean foliage
      ];

      broadleafPositions.forEach((tp, i) => {
        const yaw = rand() * Math.PI * 2;
        const sy = tp.scale * (0.92 + rand() * 0.22);
        const sxz = tp.scale * (0.94 + rand() * 0.16);
        _dummy.position.set(tp.x, tp.onSidewalk ? 0.12 : -0.04, tp.z);
        _dummy.rotation.set((rand() - 0.5) * 0.04, yaw, (rand() - 0.5) * 0.04);
        _dummy.scale.set(sxz, sy, sxz);
        _dummy.updateMatrix();
        trunkInst.setMatrixAt(i, _dummy.matrix);
        canopyInst.setMatrixAt(i, _dummy.matrix);

        _color.setHex(leafTintPalette[Math.floor(rand() * leafTintPalette.length)]);
        canopyInst.setColorAt(i, _color);
      });

      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();

      this.worldGroup.add(trunkInst, canopyInst);
    }

    // 4b. Lusophone Coastal Palm Trees (curved ringed trunks + 11 arched V-folded 3D palm fronds swaying in sea breeze!)
    if (palmPositions.length > 0) {
      const { trunkGeo: palmTrunkGeo, frondGeo: palmFrondGeo } = createPalmTreeGeometries();
      const palmFrondMat = new THREE.MeshStandardMaterial({
        map: this.textures.palmFrondMap,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
        envMapIntensity: 0.28,
        color: 0xffffff,
      });
      this.applyWindSway(palmFrondMat, 0.34, 1.55, 4.2, 7.6, 0.07);

      const pCount = palmPositions.length;
      const pTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, barkMat, pCount);
      const pFrondInst = new THREE.InstancedMesh(palmFrondGeo, palmFrondMat, pCount);
      pTrunkInst.castShadow = true;
      pFrondInst.castShadow = true;

      palmPositions.forEach((tp, i) => {
        const yaw = rand() * Math.PI * 2;
        const sy = tp.scale * (0.95 + rand() * 0.24);
        _dummy.position.set(tp.x, tp.onSidewalk ? 0.12 : -0.04, tp.z);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.set(tp.scale, sy, tp.scale);
        _dummy.updateMatrix();
        pTrunkInst.setMatrixAt(i, _dummy.matrix);
        pFrondInst.setMatrixAt(i, _dummy.matrix);

        _color.setHex(rand() > 0.45 ? 0xf2f6e6 : 0xdce6cc);
        pFrondInst.setColorAt(i, _color);
      });

      pTrunkInst.instanceMatrix.needsUpdate = true;
      pFrondInst.instanceMatrix.needsUpdate = true;
      if (pFrondInst.instanceColor) pFrondInst.instanceColor.needsUpdate = true;
      pTrunkInst.computeBoundingSphere();
      pFrondInst.computeBoundingSphere();

      this.worldGroup.add(pTrunkInst, pFrondInst);
    }

    // 4c. Grounded Sidewalk Tree-Pit Planter Soil & Soft Contact Shadows under EVERY tree!
    const allTrees = [...broadleafPositions, ...palmPositions];
    const sidewalkTrees = allTrees.filter((t) => t.onSidewalk);
    if (sidewalkTrees.length > 0) {
      const pitGeo = new THREE.BoxGeometry(1.18, 0.05, 1.18);
      const pitMat = new THREE.MeshStandardMaterial({
        color: 0x3b2f24,
        bumpMap: this.textures.grassBump,
        bumpScale: 0.08,
        roughness: 0.96,
        envMapIntensity: 0.18,
      });
      const pitInst = new THREE.InstancedMesh(pitGeo, pitMat, sidewalkTrees.length);
      sidewalkTrees.forEach((tp, i) => {
        _dummy.position.set(tp.x, 0.145, tp.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        pitInst.setMatrixAt(i, _dummy.matrix);
      });
      pitInst.instanceMatrix.needsUpdate = true;
      pitInst.computeBoundingSphere();
      this.worldGroup.add(pitInst);
    }

    if (allTrees.length > 0) {
      const shadowGeo = new THREE.PlaneGeometry(4.6, 4.6);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactShadowMap,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, allTrees.length);
      allTrees.forEach((tp, i) => {
        _dummy.position.set(tp.x, tp.onSidewalk ? 0.155 : 0.015, tp.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(tp.scale, 1, tp.scale);
        _dummy.updateMatrix();
        shadowInst.setMatrixAt(i, _dummy.matrix);
      });
      shadowInst.instanceMatrix.needsUpdate = true;
      shadowInst.computeBoundingSphere();
      this.worldGroup.add(shadowInst);
    }

    // 4d. Instanced 3D Roadside Grass Blade Tufts (breaks up flat ground along curbs, parks, and highway shoulders!)
    const tuftPositions: Array<{ x: number; z: number; scale: number; yaw: number }> = [];
    for (let z = 36; z > -routeLen - 150; z -= 4.2) {
      const hw = isHighwaySection(z);
      for (const side of [-1, 1] as const) {
        if (!isClearOfJunction(z, side, 6)) continue;
        // 2-3 lush grass tufts along the green verge just outside the sidewalk / highway shoulder
        const tuftCount = hw ? 3 : 2;
        for (let k = 0; k < tuftCount; k++) {
          const offset = hw
            ? this.roadWidth / 2 + 1.4 + rand() * 14.0
            : this.roadWidth / 2 + 3.9 + rand() * 6.5;
          const tx = side * offset;
          const tz = z + (rand() - 0.5) * 3.8;
          if (!isClearOfSideArms(tx, tz, 6.5)) continue;
          tuftPositions.push({
            x: tx,
            z: tz,
            scale: 0.72 + rand() * 0.92,
            yaw: rand() * Math.PI * 2,
          });
        }
      }
    }
    // Additional grass tufts flanking the inner verges of Ring Boulevards
    for (let z = 12; z > -routeLen - 35; z -= 9.5) {
      if (isHighwaySection(z)) continue;
      for (const side of [-1, 1] as const) {
        const tx = side * (SIDE_AVE_X - SIDE_AVE_WIDTH / 2 - 1.4 - rand() * 4.5);
        const tz = z + (rand() - 0.5) * 4.0;
        if (!isClearOfSideArms(tx, tz, 6.5)) continue;
        tuftPositions.push({
          x: tx,
          z: tz,
          scale: 0.75 + rand() * 0.85,
          yaw: rand() * Math.PI * 2,
        });
      }
    }

    if (tuftPositions.length > 0) {
      const tuftGeo = createGrassTuftGeometry();
      const tuftMat = new THREE.MeshStandardMaterial({
        map: this.textures.grassTuftMap,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.22,
        color: 0xffffff,
      });
      this.applyWindSway(tuftMat, 0.14, 2.35, 0.05, 0.72, 0.035);
      const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftPositions.length);
      const tuftTints = [0xeaf2dc, 0xd4e2be, 0xc8daae, 0xf0ebd0];
      tuftPositions.forEach((tp, i) => {
        _dummy.position.set(tp.x, -0.05, tp.z);
        _dummy.rotation.set(0, tp.yaw, 0);
        _dummy.scale.set(tp.scale, tp.scale * (0.85 + rand() * 0.35), tp.scale);
        _dummy.updateMatrix();
        tuftInst.setMatrixAt(i, _dummy.matrix);
        _color.setHex(tuftTints[Math.floor(rand() * tuftTints.length)]);
        tuftInst.setColorAt(i, _color);
      });
      tuftInst.instanceMatrix.needsUpdate = true;
      if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
      tuftInst.computeBoundingSphere();
      this.worldGroup.add(tuftInst);
    }

    // 4e. Ambient Soaring Coastal Birds gliding high over the avenue & hills
    const birdMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.75,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const birdBodyGeo = new THREE.ConeGeometry(0.14, 0.68, 5);
    birdBodyGeo.rotateX(Math.PI / 2);
    const wingGeo = new THREE.PlaneGeometry(0.95, 0.32);
    wingGeo.rotateX(-Math.PI / 2);
    const birdCount = 12;
    for (let b = 0; b < birdCount; b++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(birdBodyGeo, birdMat);
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.set(-0.46, 0.02, 0);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.set(0.46, 0.02, 0);
      group.add(body, leftWing, rightWing);
      const baseX = (rand() - 0.5) * 90;
      const baseY = 26 + rand() * 24;
      const baseZ = -40 - (b / birdCount) * routeLen;
      group.position.set(baseX, baseY, baseZ);
      this.worldGroup.add(group);
      this.skyBirds.push({
        group,
        leftWing,
        rightWing,
        baseX,
        baseY,
        baseZ,
        radiusX: 28 + rand() * 34,
        radiusZ: 34 + rand() * 44,
        speed: 0.14 + rand() * 0.12,
        phase: rand() * Math.PI * 2,
        flapSpeed: 3.4 + rand() * 1.8,
      });
    }

    // Highway guardrails (only in the clear highway stretch between roundabouts)
    if (routeLen > 1800) {
      const railLen = 650;
      const railMidZ = -1465;
      const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.8 });
      const railGeo = new THREE.BoxGeometry(0.12, 0.34, railLen);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(side * (this.roadWidth / 2 + 0.55), 0.65, railMidZ);
        this.worldGroup.add(rail);
      }
    }
  }

  private spawnAiTraffic(): void {
    const palette = [
      0xe5e9f0, // Pearl White
      0x94a3b8, // Metallic Silver
      0x273449, // Obsidian Navy
      0x881337, // Deep Crimson Metallic
      0x1e463a, // Forest Emerald
      0x334155, // Graphite Slate
      0x7c4a21, // Metallic Bronze
      0xd97706, // Amber Taxi/Coupe
      0x0284c7, // Transit Blue
      0xbe123c, // Sport Red
    ];
    const oncomingClasses: TrafficVehicleVariant[] = [
      'sedan',
      'bus',
      'motorcycle',
      'suv',
      'truck',
      'hatchback',
      'van',
      'bicycle',
      'sedan',
      'motorcycle',
    ];

    // 1. Multiple Same-Lane Vehicles Ahead (bicycles, buses, trucks, motorcycles, vans, cars)
    //    Enables continuous evaluation of overtaking, signaling, safe following distance & cyclist lateral clearance!
    const isMultiLane = this.route.lanesPerDirection === 2;
    const rOuter = this.rightLaneX;
    const rInner = this.fastRightLaneX;
    const lOuter = this.leftLaneX;
    const lInner = this.fastLeftLaneX;

    const density = this.route.trafficDensity;
    const sameLaneSpecs: Array<{
      z: number;
      speedKmh: number;
      variant: TrafficVehicleVariant;
      color: number;
      laneOffsetX?: number;
    }> =
      this.routeId === 'full_exam'
        ? [
            { z: -78, speedKmh: 16, variant: 'bicycle', color: 0x0ea5e9, laneOffsetX: rOuter + 0.95 },
            { z: -195, speedKmh: 31, variant: 'bus', color: 0x0284c7 },
            { z: -380, speedKmh: 43, variant: 'motorcycle', color: 0xdc2626 },
            { z: -615, speedKmh: 34, variant: 'truck', color: 0xe2e8f0 },
            { z: -835, speedKmh: 17, variant: 'bicycle', color: 0x10b981, laneOffsetX: rOuter + 0.95 },
            { z: -1175, speedKmh: 37, variant: 'van', color: 0xf1f5f9 },
            { z: -1365, speedKmh: 52, variant: 'truck', color: 0x1d4ed8 },
            { z: -1610, speedKmh: 56, variant: 'bus', color: 0xd97706 },
            { z: -1960, speedKmh: 42, variant: 'motorcycle', color: 0x1e293b },
            { z: -2220, speedKmh: 36, variant: 'sedan', color: 0xcbd5e1 },
          ]
        : isMultiLane
          ? [
              // 2+2 multi-lane traffic: heavy/slower vehicles on outer right lane, faster cars on inner lane!
              { z: -85, speedKmh: 36, variant: 'bus', color: 0x0284c7, laneOffsetX: rOuter },
              { z: -150, speedKmh: 54, variant: 'sedan', color: 0x94a3b8, laneOffsetX: rInner },
              { z: -290, speedKmh: 40, variant: 'truck', color: 0xe2e8f0, laneOffsetX: rOuter },
              { z: -420, speedKmh: 62, variant: 'suv', color: 0x273449, laneOffsetX: rInner },
              { z: -580, speedKmh: 44, variant: 'van', color: 0xf1f5f9, laneOffsetX: rOuter },
              { z: -760, speedKmh: 66, variant: 'motorcycle', color: 0xdc2626, laneOffsetX: rInner },
              { z: -980, speedKmh: 48, variant: 'truck', color: 0x1d4ed8, laneOffsetX: rOuter },
              { z: -1180, speedKmh: 72, variant: 'sedan', color: 0xbe123c, laneOffsetX: rInner },
              { z: -1450, speedKmh: 52, variant: 'bus', color: 0xd97706, laneOffsetX: rOuter },
              { z: -1680, speedKmh: 74, variant: 'suv', color: 0x1e463a, laneOffsetX: rInner },
            ]
          : [
              { z: -72, speedKmh: 16, variant: 'bicycle', color: 0x0ea5e9, laneOffsetX: rOuter + 0.95 },
              { z: -175, speedKmh: 42, variant: 'motorcycle', color: 0xdc2626 },
              { z: -285, speedKmh: 30, variant: 'bus', color: 0x0284c7 },
              { z: -430, speedKmh: 35, variant: 'van', color: 0xf1f5f9 },
              { z: -595, speedKmh: 33, variant: 'truck', color: 0x334155 },
              { z: -765, speedKmh: 38, variant: 'sedan', color: 0xcbd5e1 },
            ];

    let activeSameLaneSpecs = sameLaneSpecs;
    if (density === 'none') {
      activeSameLaneSpecs = [];
    } else if (density === 'low') {
      activeSameLaneSpecs = sameLaneSpecs.filter((_, idx) => idx % 2 === 0);
    } else if (density === 'high') {
      const extraSpecs: typeof sameLaneSpecs = [];
      for (let z = -125; Math.abs(z) < this.route.lengthM - 90; z -= 215) {
        const idx = Math.abs(Math.round(z / 215));
        const variant = oncomingClasses[(idx + 3) % oncomingClasses.length];
        extraSpecs.push({
          z,
          speedKmh: variant === 'bicycle' ? 16 : 34 + (idx % 3) * 6,
          variant,
          color: palette[(idx + 2) % palette.length],
          laneOffsetX: variant === 'bicycle' ? rOuter + 0.95 : isMultiLane && idx % 2 === 1 ? rInner : rOuter,
        });
      }
      activeSameLaneSpecs = [...sameLaneSpecs, ...extraSpecs];
    }

    for (const sp of activeSameLaneSpecs) {
      if (Math.abs(sp.z) > this.route.lengthM - 60) continue;
      const rig = buildTrafficCar(this.textures, sp.variant, sp.color);
      const lx = sp.laneOffsetX ?? rOuter;
      rig.root.position.set(lx, 0, sp.z);
      this.worldGroup.add(rig.root);
      this.aiCars.push({
        rig,
        variant: sp.variant,
        lane: 'same',
        x: lx,
        z: sp.z,
        initialX: lx,
        initialZ: sp.z,
        laneOffsetX: lx,
        speedMs: sp.speedKmh / 3.6,
        baseSpeedMs: sp.speedKmh / 3.6,
        headingY: 0,
        collisionCooldown: 0,
      });
    }

    // 2. Oncoming traffic in left lane(s) (mixed cars, buses, motorcycles, trucks, cyclists!)
    const baseOncomingCount = this.routeId === 'full_exam' || isMultiLane ? 11 : 6;
    const oncomingCount =
      density === 'none'
        ? 0
        : density === 'low'
          ? Math.max(2, Math.round(baseOncomingCount * 0.45))
          : density === 'high'
            ? Math.max(baseOncomingCount + 4, Math.ceil(this.route.lengthM / 145))
            : baseOncomingCount;
    const oncomingStep = density === 'high' ? 145 : density === 'low' ? 260 : 195;

    for (let i = 0; i < oncomingCount; i++) {
      const z = -155 - i * oncomingStep;
      if (density && Math.abs(z) > this.route.lengthM - 40) continue;
      const variant = oncomingClasses[i % oncomingClasses.length];
      const lx =
        isMultiLane
          ? i % 2 === 0
            ? lOuter
            : lInner
          : variant === 'bicycle'
            ? lOuter - 0.95
            : lOuter;
      const speedKmh =
        variant === 'bicycle'
          ? 17
          : variant === 'bus' || variant === 'truck'
            ? 38
            : 44 + (i % 3) * 7;
      const rig = buildTrafficCar(this.textures, variant, palette[i % palette.length]);
      rig.root.position.set(lx, 0, z);
      rig.root.rotation.y = Math.PI;
      this.worldGroup.add(rig.root);
      this.aiCars.push({
        rig,
        variant,
        lane: 'oncoming',
        x: lx,
        z,
        initialX: lx,
        initialZ: z,
        laneOffsetX: lx,
        speedMs: speedKmh / 3.6,
        baseSpeedMs: speedKmh / 3.6,
        headingY: Math.PI,
        collisionCooldown: 0,
      });
    }

    // 3. Cross-traffic vehicles at STOP intersections
    this.route.stops.forEach((st, idx) => {
      if (!st.hasCrossRoad || st.spawnCrossTraffic === false) return;
      const variant: TrafficVehicleVariant = idx % 2 === 0 ? 'suv' : 'motorcycle';
      const rig = buildTrafficCar(this.textures, variant, idx % 2 === 0 ? 0x881337 : 0x0284c7);
      const cz = st.z - 6.8;
      rig.root.position.set(-22, 0, cz);
      rig.root.rotation.y = -Math.PI / 2;
      this.worldGroup.add(rig.root);
      this.aiCars.push({
        rig,
        variant,
        lane: 'cross',
        x: -22,
        z: cz,
        initialX: -22,
        initialZ: cz,
        speedMs: 9.2,
        baseSpeedMs: 9.2,
        headingY: -Math.PI / 2,
        crossCenterZ: cz,
        crossDir: 1,
        collisionCooldown: 0,
      });
    });

    // 4. Circulating AI Vehicles inside EVERY Roundabout (counter-clockwise, mixed classes!)
    const rbVariants: TrafficVehicleVariant[] = ['hatchback', 'motorcycle', 'sedan', 'van'];
    this.route.roundabouts.forEach((rb, rbIdx) => {
      const circCount = Math.max(0, Math.min(4, rb.circulatingCount ?? 2));
      if (circCount === 0) return;
      const circRadius = rb.innerRadius + 3.4;
      for (let k = 0; k < circCount; k++) {
        const initAngle = (k * Math.PI * 2) / circCount + 0.7;
        const speedMs = 7.4;
        const rbVariant = rbVariants[(rbIdx * 2 + k) % rbVariants.length];
        const rig = buildTrafficCar(
          this.textures,
          rbVariant,
          palette[(rbIdx * 2 + k + 1) % palette.length]
        );
        const x = Math.sin(initAngle) * circRadius;
        const z = rb.centerZ + Math.cos(initAngle) * circRadius;
        rig.root.position.set(x, 0, z);
        rig.root.rotation.y = initAngle - Math.PI / 2;
        this.worldGroup.add(rig.root);
        this.aiCars.push({
          rig,
          variant: rbVariant,
          lane: 'roundabout',
          x,
          z,
          initialX: x,
          initialZ: z,
          speedMs,
          baseSpeedMs: speedMs,
          headingY: initAngle - Math.PI / 2,
          rbCenterZ: rb.centerZ,
          rbRadius: circRadius,
          rbAngle: initAngle,
          rbAngularSpeed: speedMs / circRadius,
          collisionCooldown: 0,
        });
      }
    });

    // 5. Junction AI Vehicles (approaching from right at t_right / crossroad_yield; waiting at t_left)
    for (const jn of this.route.junctions) {
      if (jn.spawnTraffic === false) continue;
      if (jn.kind === 't_right' || jn.kind === 'crossroad_yield') {
        const variant: TrafficVehicleVariant = jn.kind === 't_right' ? 'suv' : 'motorcycle';
        const rig = buildTrafficCar(
          this.textures,
          variant,
          jn.kind === 't_right' ? 0x1e40af : 0x92400e
        );
        const startX = 24;
        const laneZ = jn.z - 2.3;
        rig.root.position.set(startX, 0, laneZ);
        rig.root.rotation.y = Math.PI / 2;
        this.worldGroup.add(rig.root);
        this.aiCars.push({
          rig,
          variant,
          lane: 'junction_right',
          x: startX,
          z: laneZ,
          initialX: startX,
          initialZ: laneZ,
          speedMs: 0,
          baseSpeedMs: 8.6,
          headingY: Math.PI / 2,
          junctionId: jn.id,
          junctionActive: false,
          crossCenterZ: laneZ,
          collisionCooldown: 0,
        });
      } else if (jn.kind === 't_left') {
        const rig = buildTrafficCar(this.textures, 'sedan', 0x475569);
        const waitX = -8.6;
        const laneZ = jn.z + 2.3;
        rig.root.position.set(waitX, 0, laneZ);
        rig.root.rotation.y = -Math.PI / 2;
        this.worldGroup.add(rig.root);
        this.aiCars.push({
          rig,
          variant: 'sedan',
          lane: 'junction_left',
          x: waitX,
          z: laneZ,
          initialX: waitX,
          initialZ: laneZ,
          speedMs: 0,
          baseSpeedMs: 0,
          headingY: -Math.PI / 2,
          junctionId: jn.id,
          collisionCooldown: 0,
        });
      }
    }

    // 6. East & West Parallel Ring Boulevard Traffic (alive, two-way mixed vehicles when the student turns!)
    const ringPool: Array<{ variant: TrafficVehicleVariant; speedKmh: number; color: number }> = [
      { variant: 'bus', speedKmh: 32, color: 0x0284c7 },
      { variant: 'sedan', speedKmh: 42, color: 0xe5e9f0 },
      { variant: 'motorcycle', speedKmh: 44, color: 0xdc2626 },
      { variant: 'truck', speedKmh: 34, color: 0x475569 },
      { variant: 'bicycle', speedKmh: 16, color: 0x10b981 },
      { variant: 'suv', speedKmh: 40, color: 0x1e463a },
    ];
    const perRingCount = this.routeId === 'full_exam' ? 6 : 4;
    const zSpan = Math.max(450, this.route.lengthM - 80);

    for (const side of [-1, 1] as const) {
      const aveX = side * SIDE_AVE_X;
      for (let i = 0; i < perRingCount; i++) {
        const spec = ringPool[(i + (side === 1 ? 0 : 2)) % ringPool.length];
        const goingNorth = i % 2 === 0;
        const laneX = goingNorth
          ? aveX + RIGHT_LANE_X + (spec.variant === 'bicycle' ? 0.9 : 0)
          : aveX - RIGHT_LANE_X - (spec.variant === 'bicycle' ? 0.9 : 0);
        const initZ = -60 - (i / perRingCount) * zSpan;
        const headingY = goingNorth ? 0 : Math.PI;
        const rig = buildTrafficCar(this.textures, spec.variant, spec.color);
        rig.root.position.set(laneX, 0, initZ);
        rig.root.rotation.y = headingY;
        this.worldGroup.add(rig.root);
        this.aiCars.push({
          rig,
          variant: spec.variant,
          lane: goingNorth ? 'ring_north' : 'ring_south',
          x: laneX,
          z: initZ,
          initialX: laneX,
          initialZ: initZ,
          ringX: aveX,
          laneOffsetX: laneX,
          speedMs: spec.speedKmh / 3.6,
          baseSpeedMs: spec.speedKmh / 3.6,
          headingY,
          collisionCooldown: 0,
        });
      }
    }
  }

  private resetAiTrafficPositions(): void {
    this.aiHornGlobalCooldown = 0;
    for (let idx = 0; idx < this.aiCars.length; idx++) {
      const ai = this.aiCars[idx];
      ai.collisionCooldown = 0;
      ai.overtakenAwarded = false;
      ai.overtakenChecked = false;
      ai.stopPauseTimer = 0;
      ai.clearedStopId = undefined;
      ai.stuckTimer = 0;
      ai.blinker = 'none';
      ai.blinkerPhaseOffset = (idx * 0.19) % 0.84;
      ai.hornCooldown = 0;
      ai.honkFlashTimer = 0;
      ai.playerBlockTimer = 0;
      ai.overtakeState = 'none';
      ai.overtakeTarget = null;
      ai.currentLaneOffset = ai.laneOffsetX ?? ai.initialX;
      ai.rig.leftBlinkerMat.emissiveIntensity = 0;
      ai.rig.rightBlinkerMat.emissiveIntensity = 0;
      if (
        ai.lane === 'same' ||
        ai.lane === 'oncoming' ||
        ai.lane === 'ring_north' ||
        ai.lane === 'ring_south'
      ) {
        ai.x = ai.initialX;
        ai.z = ai.initialZ;
        ai.speedMs = ai.baseSpeedMs;
        ai.headingY = ai.lane === 'same' || ai.lane === 'ring_north' ? 0 : Math.PI;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'cross') {
        ai.x = ai.initialX;
        ai.z = ai.initialZ;
        ai.rig.root.position.set(ai.x, 0, ai.z);
      } else if (ai.lane === 'junction_right') {
        ai.x = ai.initialX;
        ai.z = ai.initialZ;
        ai.headingY = Math.PI / 2;
        ai.speedMs = 0;
        ai.junctionActive = false;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'junction_left') {
        ai.x = ai.initialX;
        ai.z = ai.initialZ;
        ai.headingY = -Math.PI / 2;
        ai.speedMs = 0;
        ai.junctionActive = false;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      }
    }
  }

  private getActiveZone(z: number) {
    for (const zone of this.route.zones) {
      if (z <= zone.startZ && z > zone.endZ) {
        return zone;
      }
    }
    return this.route.zones[this.route.zones.length - 1];
  }

  private recordRuleEvent(
    ruleCode: string,
    title: string,
    detail: string,
    severity: EventSeverity,
    pointsDelta: number,
    signType?: SignType
  ): void {
    this.eventSeq++;
    const sanctionNote =
      severity === 'very_grave'
        ? this.country.rules.sanctions.veryGraveInhibition
        : severity === 'grave'
          ? this.country.rules.sanctions.graveInhibition
          : undefined;

    const activeZone = this.getActiveZone(this.carZ);
    const evt: RuleEvent = {
      id: `evt-${this.eventSeq}`,
      timestampSec: this.elapsedSec,
      distanceM: Math.max(0, Math.round(Math.abs(this.carZ + 6))),
      ruleCode,
      title,
      detail,
      sanctionNote,
      severity,
      pointsDelta,
      signType,
      carX: this.carX,
      carZ: this.carZ,
      carYaw: this.carYaw,
      speedKmh: Math.round(Math.abs(this.speedMs) * 3.6),
      activeSpeedLimit: activeZone.limitKmh,
    };

    // Always capture an exact replay keyframe at the moment of the event
    if (this.phase === 'driving') {
      this.captureReplayFrame(true);
    }

    this.score = THREE.MathUtils.clamp(this.score + pointsDelta, 0, 100);
    if (severity === 'very_grave') {
      this.counts.veryGrave++;
    } else {
      this.counts[severity]++;
    }
    this.events.unshift(evt);
    this.latestEvent = evt;
    this.latestEventTimer = 4.6;
    this.audio.playRuleSound(severity);

    // GTA-style Police Enforcement trigger when Police Agents mode is enabled!
    if (
      this.policeModeEnabled &&
      this.phase === 'driving' &&
      !this.policeSeq &&
      this.policeCooldown <= 0 &&
      severity !== 'compliant'
    ) {
      this.startPoliceSequence(evt);
    }

    this.emitHud();
  }

  private playerLocalToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    const sinY = Math.sin(this.carYaw);
    const cosY = Math.cos(this.carYaw);
    return new THREE.Vector3(
      this.carX + lx * cosY + lz * sinY,
      ly,
      this.carZ - lx * sinY + lz * cosY
    );
  }

  /**
   * Computes the exact road corridor axis & legal lanes at (x, z) so Police Cruisers
   * and Tow Trucks ALWAYS stay strictly on asphalt roads and NEVER drive into buildings!
   */
  private getRoadCorridorAlignment(x: number, z: number, headingYaw: number): RoadCorridorAlignment {
    // 1. Main Avenue (x near 0)
    if (Math.abs(x) <= this.roadWidth / 2 + 5.5) {
      const goingNorth = Math.cos(headingYaw) >= -0.25;
      return {
        kind: 'main',
        axis: 'z',
        dir: goingNorth ? -1 : 1,
        roadYaw: goingNorth ? 0 : Math.PI,
        centerCoord: 0,
        rightLaneCoord: goingNorth ? RIGHT_LANE_X : LEFT_LANE_X,
        leftLaneCoord: goingNorth ? LEFT_LANE_X + 0.35 : RIGHT_LANE_X - 0.35,
      };
    }
    // 2. East Parallel Ring Boulevard
    if (Math.abs(x - SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 5.5) {
      const goingNorth = Math.cos(headingYaw) >= 0;
      return {
        kind: 'ring_east',
        axis: 'z',
        dir: goingNorth ? -1 : 1,
        roadYaw: goingNorth ? 0 : Math.PI,
        centerCoord: SIDE_AVE_X,
        rightLaneCoord: SIDE_AVE_X + (goingNorth ? 2.25 : -2.25),
        leftLaneCoord: SIDE_AVE_X + (goingNorth ? -2.0 : 2.0),
      };
    }
    // 3. West Parallel Ring Boulevard
    if (Math.abs(x + SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 5.5) {
      const goingNorth = Math.cos(headingYaw) >= 0;
      return {
        kind: 'ring_west',
        axis: 'z',
        dir: goingNorth ? -1 : 1,
        roadYaw: goingNorth ? 0 : Math.PI,
        centerCoord: -SIDE_AVE_X,
        rightLaneCoord: -SIDE_AVE_X + (goingNorth ? 2.25 : -2.25),
        leftLaneCoord: -SIDE_AVE_X + (goingNorth ? -2.0 : 2.0),
      };
    }
    // 4. Side Connecting Street
    const sr = this.sideRoads.find(
      (r) => x >= r.minX - 2 && x <= r.maxX + 2 && Math.abs(z - r.z) <= r.halfWidth + 4.5
    );
    if (sr) {
      const goingEast = -Math.sin(headingYaw) >= 0;
      return {
        kind: 'side',
        axis: 'x',
        dir: goingEast ? 1 : -1,
        roadYaw: goingEast ? -Math.PI / 2 : Math.PI / 2,
        centerCoord: sr.z,
        rightLaneCoord: sr.z + (goingEast ? 2.1 : -2.1),
        leftLaneCoord: sr.z + (goingEast ? -1.9 : 1.9),
      };
    }
    // 5. Fallback: align onto nearest north-south corridor (main, east ring, or west ring)
    const dists = [
      { kind: 'main' as const, cx: 0, d: Math.abs(x) },
      { kind: 'ring_east' as const, cx: SIDE_AVE_X, d: Math.abs(x - SIDE_AVE_X) },
      { kind: 'ring_west' as const, cx: -SIDE_AVE_X, d: Math.abs(x + SIDE_AVE_X) },
    ].sort((a, b) => a.d - b.d);
    const best = dists[0];
    return {
      kind: best.kind,
      axis: 'z',
      dir: -1,
      roadYaw: 0,
      centerCoord: best.cx,
      rightLaneCoord: best.cx + 2.25,
      leftLaneCoord: best.cx - 2.0,
    };
  }

  /**
   * Computes a world point offset along a road corridor (lateral = +right/-left, forward = +ahead/-behind)
   * while clamping lateral coordinate safely onto the asphalt road surface.
   */
  private corridorPoint(
    corridor: RoadCorridorAlignment,
    refX: number,
    refZ: number,
    lateralFromCenter: number,
    forwardOffset: number
  ): THREE.Vector3 {
    const safeLat = THREE.MathUtils.clamp(lateralFromCenter, -3.35, 3.35);
    if (corridor.axis === 'z') {
      const fwdZ = refZ + corridor.dir * forwardOffset;
      const rightSign = corridor.dir === -1 ? 1 : -1;
      let laneX = corridor.centerCoord + rightSign * safeLat;
      // Curve smoothly around roundabouts on main avenue!
      if (corridor.kind === 'main') {
        for (const rb of this.roundabouts) {
          const dz = fwdZ - rb.centerZ;
          const blendR = rb.outerRadius + 6.0;
          if (Math.abs(dz) < blendR) {
            const circR = rb.innerRadius + 4.3;
            const u = dz / blendR;
            const blend = 0.5 * (1 + Math.cos(u * Math.PI));
            const sideSign = laneX >= 0 ? 1 : -1;
            laneX = laneX + sideSign * blend * (circR - Math.abs(laneX));
          }
        }
      }
      return new THREE.Vector3(laneX, 0, fwdZ);
    } else {
      const fwdX = refX + corridor.dir * forwardOffset;
      const rightSign = corridor.dir === 1 ? 1 : -1;
      const laneZ = corridor.centerCoord + rightSign * safeLat;
      return new THREE.Vector3(fwdX, 0, laneZ);
    }
  }

  /**
   * Drives the departing police cruiser naturally down the road corridor AFTER a fine
   * is completed, merging into the right lane with spinning wheels & smooth steering,
   * never clipping into buildings or disappearing right in front of the player!
   */
  private updateDepartingPoliceVehicles(dt: number): void {
    const dep = this.departingCruiser;
    if (!dep || !dep.active) return;

    // Smooth realistic acceleration up to 50 km/h (13.8 m/s)
    const targetSpeed = 13.8;
    dep.speedMs = THREE.MathUtils.damp(dep.speedMs, targetSpeed, 2.4, dt);

    const c = dep.corridor;
    const prevX = dep.x;
    const prevZ = dep.z;

    if (c.axis === 'z') {
      dep.z += c.dir * dep.speedMs * dt;
      let desiredX = c.rightLaneCoord;
      if (c.kind === 'main') {
        for (const rb of this.roundabouts) {
          const dz = dep.z - rb.centerZ;
          const blendR = rb.outerRadius + 6.0;
          if (Math.abs(dz) < blendR) {
            const circR = rb.innerRadius + 4.3;
            const u = dz / blendR;
            const blend = 0.5 * (1 + Math.cos(u * Math.PI));
            const sideSign = desiredX >= 0 ? 1 : -1;
            desiredX = desiredX + sideSign * blend * (circR - Math.abs(desiredX));
          }
        }
      }
      // Smooth lateral lane merge toward legal right lane once safely ahead of player car
      const clearOfPlayer = Math.hypot(dep.x - this.carX, dep.z - this.carZ) > 7.5;
      const targetX = clearOfPlayer ? desiredX : dep.x;
      dep.x = THREE.MathUtils.damp(dep.x, targetX, 2.2, dt);
    } else {
      dep.x += c.dir * dep.speedMs * dt;
      const clearOfPlayer = Math.hypot(dep.x - this.carX, dep.z - this.carZ) > 7.5;
      const targetZ = clearOfPlayer ? c.rightLaneCoord : dep.z;
      dep.z = THREE.MathUtils.damp(dep.z, targetZ, 2.2, dt);
    }

    const stepDx = dep.x - prevX;
    const stepDz = dep.z - prevZ;
    const stepLen = Math.hypot(stepDx, stepDz);
    dep.distanceTraveled += stepLen;
    if (stepLen > 0.001) {
      const travelYaw = Math.atan2(-stepDx, -stepDz);
      dep.yaw = lerpAngle(dep.yaw, travelYaw, Math.min(1, dt * 7.5));
    }

    this.policeCruiserRig.root.position.set(dep.x, 0, dep.z);
    this.policeCruiserRig.root.rotation.set(0, dep.yaw, 0);
    this.policeCruiserRig.brakeLightMat.emissiveIntensity = 0.35;
    for (const w of this.policeCruiserRig.wheelSpinMeshes) {
      w.rotation.x -= (dep.speedMs / 0.34) * dt;
    }

    // Only hide once the patrol cruiser has driven far away into the horizon fog (> 210m away)
    const distFromPlayer = Math.hypot(dep.x - this.carX, dep.z - this.carZ);
    if (distFromPlayer > 215 || dep.distanceTraveled > 240) {
      dep.active = false;
      this.departingCruiser = null;
      this.policeCruiserRig.root.visible = false;
    }
  }

  private startPoliceSequence(evt: RuleEvent): void {
    // Distinguish Traffic Fine (liberated after payment) vs Serious Crime / Very Grave Infraction (Arrest + Tow Truck Impound)
    // In Guided Instructor Mode ('guided'), keep learning calm — never trigger arrest Game Over!
    const titleL = evt.title.toLowerCase();
    const isArrest =
      this.sessionMode !== 'guided' &&
      (evt.severity === 'very_grave' ||
        this.counts.grave >= 2 ||
        titleL.includes('colis') ||
        titleL.includes('peão') ||
        titleL.includes('vermelho') ||
        titleL.includes('stop') ||
        titleL.includes('pare') ||
        titleL.includes('contramão'));

    const fineInfo = computeHighwayCodeFine(this.country, evt);
    const officerProfile = POLICE_OFFICERS[this.eventSeq % POLICE_OFFICERS.length];
    const trafficProfile = POLICE_OFFICERS[(this.eventSeq + 1) % POLICE_OFFICERS.length];

    this.clearActiveInputs();
    this.audio.setHorn(false);
    this.blinkerLeft = false;
    this.blinkerRight = false;
    this.hazardLights = true;

    const roadCorridor = this.getRoadCorridorAlignment(this.carX, this.carZ, this.carYaw);

    // Place patrol cruiser strictly inside the asphalt road (adjacent left lane) — NEVER inside buildings!
    const cruiserStartPos = this.corridorPoint(roadCorridor, this.carX, this.carZ, -1.9, -16.5);
    const cruiserTargetPos = this.corridorPoint(roadCorridor, this.carX, this.carZ, -1.65, 1.3);
    const cruiserYaw = roadCorridor.roadYaw - 0.14;

    const cSin = Math.sin(cruiserYaw);
    const cCos = Math.cos(cruiserYaw);
    const cruiserLocalToWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(
        cruiserTargetPos.x + lx * cCos + lz * cSin,
        ly,
        cruiserTargetPos.z - lx * cSin + lz * cCos
      );

    const cruiserFrontDoorSpot = cruiserLocalToWorld(1.42, 0, -0.35);
    const cruiserFrontSeatPos = cruiserLocalToWorld(0.40, 0, -0.20);
    const cruiserLeftDoorSpot = cruiserLocalToWorld(-1.42, 0, -0.35);
    const cruiserLeftSeatPos = cruiserLocalToWorld(-0.40, 0, -0.20);
    const cruiserRearDoorSpot = cruiserLocalToWorld(1.52, 0, 0.56);
    const cruiserRearSeatPos = cruiserLocalToWorld(0.32, 0, 0.54);

    // Player car driver-side spots
    const playerDoorSpot = this.playerLocalToWorld(-1.62, 0, 0.34);
    const playerSeatPos = this.playerLocalToWorld(-0.42, 0, 0.04);
    const playerExitSpot = this.playerLocalToWorld(-1.26, 0, 0.08);
    const playerStartPos = new THREE.Vector3(this.carX, 0, this.carZ);

    // Officer 2 (Traffic Controller) post blocking & halting oncoming/following vehicles on the asphalt
    const trafficCopPostSpot = this.corridorPoint(roadCorridor, this.carX, this.carZ, -0.6, -5.6);

    // Flatbed Tow Truck stays strictly aligned on the road right lane ahead of the player's car!
    const towStartPos = this.corridorPoint(roadCorridor, this.carX, this.carZ, 2.1, 25.5);
    const towTargetPos = this.corridorPoint(roadCorridor, this.carX, this.carZ, 2.1, 6.45);

    this.resetPoliceVisuals();
    this.policeCruiserRig.root.visible = true;
    this.policeCruiserRig.root.position.copy(cruiserStartPos);
    this.policeCruiserRig.root.rotation.set(0, roadCorridor.roadYaw, 0);
    this.policeCruiserRig.redGlowMesh.visible = true;
    this.policeCruiserRig.blueGlowMesh.visible = true;

    const openingVoice = isArrest
      ? `Atenção condutor! Estrada interrompida. Transgrediu gravemente o Código da Estrada: ${evt.title}. Vai ser detido imediatamente.`
      : `Polícia de Trânsito! Encoste e desligue o motor. Estrada temporariamente interrompida para fiscalização: ${evt.title}.`;

    this.policeSeq = {
      kind: isArrest ? 'arrest' : 'fine',
      arrestStage: 'intercept',
      fineStage: 'intercept',
      stageTimer: 0,
      totalTimer: 0,
      walkPhase: 0,
      event: evt,
      fineAmountFormatted: fineInfo.amountFormatted,
      currencyCode: fineInfo.currencyCode,
      legalArticle: fineInfo.legalArticle,
      sanctionNote: fineInfo.sanctionNote,
      officerName: officerProfile.name,
      officerBadge: officerProfile.badge,
      trafficOfficerName: trafficProfile.name,
      voiceLine: openingVoice,
      lastSpokenKey: '',
      roadCorridor,
      cruiserStartPos,
      cruiserTargetPos,
      cruiserYaw,
      cruiserPos: cruiserStartPos.clone(),
      cruiserSpeedMs: 0,
      cruiserFrontDoorSpot,
      cruiserFrontSeatPos,
      cruiserLeftDoorSpot,
      cruiserLeftSeatPos,
      cruiserRearDoorSpot,
      cruiserRearSeatPos,
      playerDoorSpot,
      playerSeatPos,
      playerExitSpot,
      playerStartPos,
      playerCarYawAtStop: this.carYaw,
      officerPos: cruiserFrontDoorSpot.clone(),
      officerYaw: cruiserYaw + Math.PI / 2,
      trafficCopPos: cruiserLeftDoorSpot.clone(),
      trafficCopPostSpot,
      trafficCopYaw: roadCorridor.roadYaw,
      trafficCopArrived: false,
      driverPos: playerSeatPos.clone(),
      driverYaw: this.carYaw - Math.PI / 2,
      towStartPos,
      towTargetPos,
      towPos: towStartPos.clone(),
      towYaw: roadCorridor.roadYaw,
      towSpeedMs: 0,
      officersBackInside: false,
      frontDoorSoundPlayed: false,
      departDoorOpenSoundPlayed: false,
      departDoorCloseSoundPlayed: false,
      playerDoorSoundPlayed: false,
      cuffSoundPlayed: false,
      rearDoorOpenSoundPlayed: false,
      rearDoorSlamSoundPlayed: false,
      hudSyncedStage: 'intercept',
    };

    if (isArrest) {
      this.audio.setPoliceSiren(true, true);
    } else {
      this.audio.playPoliceChirp();
      this.audio.setPoliceSiren(true, false);
    }
    this.speakPoliceVoice(openingVoice, 'opening');
  }

  private updatePoliceSequence(dt: number): void {
    const seq = this.policeSeq;
    if (!seq) return;

    seq.stageTimer += dt;
    seq.totalTimer += dt;

    // 1. Rapidly halt the player's vehicle smoothly during intercept
    const carLockedByTow =
      seq.kind === 'arrest' &&
      (seq.arrestStage === 'tow_depart' || seq.arrestStage === 'game_over');

    if (!carLockedByTow) {
      if (Math.abs(this.speedMs) > 0.05) {
        const brakeDecel = 18.0 * dt;
        if (Math.abs(this.speedMs) <= brakeDecel) this.speedMs = 0;
        else this.speedMs -= Math.sign(this.speedMs) * brakeDecel;
        const sinY = Math.sin(this.carYaw);
        const cosY = Math.cos(this.carYaw);
        this.carX -= sinY * this.speedMs * dt;
        this.carZ -= cosY * this.speedMs * dt;
        this.playerRig.root.position.set(this.carX, 0, this.carZ);
        this.playerRig.brakeLightMat.emissiveIntensity = 4.2;

        // Keep road-aligned anchor spots synced during player's slight deceleration slide
        if (seq.stageTimer < 0.7 && (seq.arrestStage === 'intercept' || seq.fineStage === 'intercept')) {
          seq.playerStartPos.set(this.carX, 0, this.carZ);
          seq.cruiserTargetPos.copy(this.corridorPoint(seq.roadCorridor, this.carX, this.carZ, -1.65, 1.3));
          const cSin = Math.sin(seq.cruiserYaw);
          const cCos = Math.cos(seq.cruiserYaw);
          seq.cruiserFrontDoorSpot.set(
            seq.cruiserTargetPos.x + 1.42 * cCos - 0.35 * cSin,
            0,
            seq.cruiserTargetPos.z - 1.42 * cSin - 0.35 * cCos
          );
          seq.cruiserFrontSeatPos.set(
            seq.cruiserTargetPos.x + 0.40 * cCos - 0.20 * cSin,
            0,
            seq.cruiserTargetPos.z - 0.40 * cSin - 0.20 * cCos
          );
          seq.cruiserLeftDoorSpot.set(
            seq.cruiserTargetPos.x - 1.42 * cCos - 0.35 * cSin,
            0,
            seq.cruiserTargetPos.z + 1.42 * cSin - 0.35 * cCos
          );
          seq.cruiserLeftSeatPos.set(
            seq.cruiserTargetPos.x - 0.40 * cCos - 0.20 * cSin,
            0,
            seq.cruiserTargetPos.z + 0.40 * cSin - 0.20 * cCos
          );
          seq.cruiserRearDoorSpot.set(
            seq.cruiserTargetPos.x + 1.52 * cCos + 0.56 * cSin,
            0,
            seq.cruiserTargetPos.z - 1.52 * cSin + 0.56 * cCos
          );
          seq.cruiserRearSeatPos.set(
            seq.cruiserTargetPos.x + 0.32 * cCos + 0.54 * cSin,
            0,
            seq.cruiserTargetPos.z - 0.32 * cSin + 0.54 * cCos
          );
          seq.playerDoorSpot.copy(this.playerLocalToWorld(-1.62, 0, 0.34));
          seq.playerSeatPos.copy(this.playerLocalToWorld(-0.42, 0, 0.04));
          seq.playerExitSpot.copy(this.playerLocalToWorld(-1.26, 0, 0.08));
          seq.trafficCopPostSpot.copy(this.corridorPoint(seq.roadCorridor, this.carX, this.carZ, -0.6, -5.6));
          seq.towStartPos.copy(this.corridorPoint(seq.roadCorridor, this.carX, this.carZ, 2.1, 25.5));
          seq.towTargetPos.copy(this.corridorPoint(seq.roadCorridor, this.carX, this.carZ, 2.1, 6.45));
        }
      } else {
        this.speedMs = 0;
        this.playerRig.brakeLightMat.emissiveIntensity = 2.6;
      }
    }

    this.audio.updateEngine(0, 0.14, 0, false);

    // 2. Strobe Police Patrol Interceptor Red & Blue LED Lightbar + Bull-Bar Wig-Wags + PointLight
    const flashPhase = Math.floor(seq.totalTimer * 9.5) % 2 === 0;
    const lightsActive = !(seq.kind === 'fine' && seq.fineStage === 'officer_depart' && seq.stageTimer > 2.0);
    if (lightsActive) {
      this.policeCruiserRig.redLightMat.emissiveIntensity = flashPhase ? 9.5 : 0.4;
      this.policeCruiserRig.blueLightMat.emissiveIntensity = flashPhase ? 0.4 : 9.5;
      this.policeCruiserRig.redGlowMesh.visible = flashPhase;
      this.policeCruiserRig.blueGlowMesh.visible = !flashPhase;
      this.policeCruiserRig.sirenPointLight.color.setHex(flashPhase ? 0xff2222 : 0x2563eb);
      this.policeCruiserRig.sirenPointLight.intensity = 7.5;
    } else {
      this.policeCruiserRig.redLightMat.emissiveIntensity = 0.2;
      this.policeCruiserRig.blueLightMat.emissiveIntensity = 0.2;
      this.policeCruiserRig.redGlowMesh.visible = false;
      this.policeCruiserRig.blueGlowMesh.visible = false;
      this.policeCruiserRig.sirenPointLight.intensity = 0;
    }

    // 3. Strobe Tow Truck Amber Beacons whenever visible
    if (this.towTruckRig.root.visible) {
      const amberPulse = Math.floor(seq.totalTimer * 7.2) % 2 === 0;
      this.towTruckRig.amberBeaconMat.emissiveIntensity = amberPulse ? 9.0 : 1.2;
      this.towTruckRig.amberGlowMesh.visible = amberPulse;
      this.towTruckRig.beaconLight.intensity = amberPulse ? 7.0 : 1.5;
    }

    const faceToward = (from: THREE.Vector3, to: THREE.Vector3) =>
      Math.atan2(to.x - from.x, to.z - from.z);

    // Helper: deploy Officer 2 (Traffic Control Officer) & 3 reflective roadblock cones on the asphalt
    const deployTrafficControlOfficer = () => {
      seq.trafficCopPos.copy(seq.cruiserLeftDoorSpot);
      seq.trafficCopArrived = false;
      this.trafficCopRig.root.visible = true;
      this.trafficCopRig.root.position.copy(seq.trafficCopPos);
      if (this.trafficCopRig.batonMesh) this.trafficCopRig.batonMesh.visible = true;
      const coneLats = [-2.5, -0.3, 1.9];
      for (let i = 0; i < this.policeCones.length; i++) {
        this.policeCones[i].position.copy(
          this.corridorPoint(seq.roadCorridor, this.carX, this.carZ, coneLats[i] ?? 0, -7.2)
        );
        this.policeCones[i].visible = true;
      }
    };

    // Helper: animate Officer 2 walking to post and waving traffic-stop baton
    const updateTrafficControlStanding = () => {
      if (!this.trafficCopRig.root.visible) return;
      if (!seq.trafficCopArrived) {
        const dist = seq.trafficCopPos.distanceTo(seq.trafficCopPostSpot);
        if (dist > 0.14) {
          const step = Math.min(dist, 3.1 * dt);
          const dir = seq.trafficCopPostSpot.clone().sub(seq.trafficCopPos).normalize();
          seq.trafficCopPos.addScaledVector(dir, step);
          seq.trafficCopYaw = faceToward(seq.trafficCopPos, seq.trafficCopPostSpot);
          this.trafficCopRig.root.position.copy(seq.trafficCopPos);
          this.trafficCopRig.root.rotation.y = seq.trafficCopYaw;
          animateRealisticPerson(this.trafficCopRig, seq.totalTimer * 8.0, 'walk');
        } else {
          seq.trafficCopArrived = true;
          seq.trafficCopPos.copy(seq.trafficCopPostSpot);
          this.trafficCopRig.root.position.copy(seq.trafficCopPos);
        }
      } else {
        seq.trafficCopYaw = seq.roadCorridor.roadYaw;
        this.trafficCopRig.root.rotation.y = seq.trafficCopYaw;
        animateRealisticPerson(this.trafficCopRig, seq.totalTimer, 'traffic_stop');
      }
    };

    /**
     * Realistic 4-step boarding animation for BOTH Officer 1 & Officer 2:
     *   0.00..1.05s: Walk back to front doors (cones stowed)
     *   1.05..1.48s: Swing BOTH front doors wide open with door-open SFX
     *   1.48..1.98s: Both officers visibly step sideways & sit down into seats, then vanish inside cabin
     *   1.98..2.38s: Swing BOTH front doors firmly shut with door-slam SFX
     * Returns true once BOTH officers are seated inside and BOTH doors are fully closed!
     */
    const animateRealisticDualBoarding = (
      elapsedBoard: number,
      off1Start: THREE.Vector3
    ): boolean => {
      for (const cone of this.policeCones) cone.visible = false;
      if (this.trafficCopRig.batonMesh) this.trafficCopRig.batonMesh.visible = false;

      if (elapsedBoard < 1.05) {
        const walkT = THREE.MathUtils.clamp(elapsedBoard / 1.05, 0, 1);
        seq.officerPos.lerpVectors(off1Start, seq.cruiserFrontDoorSpot, walkT);
        // Push officer smoothly around solid car hulls so nobody ever walks through the middle of a vehicle!
        this.pushPersonOutsideVehicleHull(seq.officerPos, this.carX, this.carZ, this.carYaw, 1.25, 2.55);
        this.pushPersonOutsideVehicleHull(
          seq.officerPos,
          this.policeCruiserRig.root.position.x,
          this.policeCruiserRig.root.position.z,
          this.policeCruiserRig.root.rotation.y,
          1.22,
          2.6
        );
        seq.officerYaw = faceToward(seq.officerPos, seq.cruiserFrontDoorSpot);
        this.policeOfficerRig.root.visible = true;
        this.policeOfficerRig.root.position.copy(seq.officerPos);
        this.policeOfficerRig.root.rotation.y = seq.officerYaw;
        animateRealisticPerson(this.policeOfficerRig, seq.totalTimer * 7.8, 'walk');

        seq.trafficCopPos.lerpVectors(seq.trafficCopPostSpot, seq.cruiserLeftDoorSpot, walkT);
        this.pushPersonOutsideVehicleHull(seq.trafficCopPos, this.carX, this.carZ, this.carYaw, 1.25, 2.55);
        this.pushPersonOutsideVehicleHull(
          seq.trafficCopPos,
          this.policeCruiserRig.root.position.x,
          this.policeCruiserRig.root.position.z,
          this.policeCruiserRig.root.rotation.y,
          1.22,
          2.6
        );
        seq.trafficCopYaw = faceToward(seq.trafficCopPos, seq.cruiserLeftDoorSpot);
        this.trafficCopRig.root.visible = true;
        this.trafficCopRig.root.position.copy(seq.trafficCopPos);
        this.trafficCopRig.root.rotation.y = seq.trafficCopYaw;
        animateRealisticPerson(this.trafficCopRig, seq.totalTimer * 7.8 + 0.5, 'walk');
        return false;
      }

      if (elapsedBoard < 1.48) {
        if (!seq.departDoorOpenSoundPlayed) {
          seq.departDoorOpenSoundPlayed = true;
          this.audio.playCarDoorSound(true);
        }
        this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.frontDoorPivot.rotation.y,
          1.12,
          9,
          dt
        );
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
          -1.12,
          9,
          dt
        );
        this.policeOfficerRig.root.position.copy(seq.cruiserFrontDoorSpot);
        this.policeOfficerRig.root.rotation.y = faceToward(seq.cruiserFrontDoorSpot, seq.cruiserFrontSeatPos);
        animateRealisticPerson(this.policeOfficerRig, seq.totalTimer, 'reach_door');

        this.trafficCopRig.root.position.copy(seq.cruiserLeftDoorSpot);
        this.trafficCopRig.root.rotation.y = faceToward(seq.cruiserLeftDoorSpot, seq.cruiserLeftSeatPos);
        animateRealisticPerson(this.trafficCopRig, seq.totalTimer, 'reach_door');
        return false;
      }

      if (elapsedBoard < 1.98) {
        const sitT = THREE.MathUtils.clamp((elapsedBoard - 1.48) / 0.50, 0, 1);
        seq.officerPos.lerpVectors(seq.cruiserFrontDoorSpot, seq.cruiserFrontSeatPos, sitT);
        this.policeOfficerRig.root.position.set(seq.officerPos.x, -sitT * 0.26, seq.officerPos.z);
        this.policeOfficerRig.root.rotation.y = faceToward(seq.cruiserFrontDoorSpot, seq.cruiserFrontSeatPos);
        animateRealisticPerson(this.policeOfficerRig, seq.totalTimer, 'idle');

        seq.trafficCopPos.lerpVectors(seq.cruiserLeftDoorSpot, seq.cruiserLeftSeatPos, sitT);
        this.trafficCopRig.root.position.set(seq.trafficCopPos.x, -sitT * 0.26, seq.trafficCopPos.z);
        this.trafficCopRig.root.rotation.y = faceToward(seq.cruiserLeftDoorSpot, seq.cruiserLeftSeatPos);
        animateRealisticPerson(this.trafficCopRig, seq.totalTimer, 'idle');
        return false;
      }

      // Officers are seated inside — close both front doors cleanly with slam SFX!
      this.policeOfficerRig.root.visible = false;
      this.trafficCopRig.root.visible = false;
      this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.frontDoorPivot.rotation.y,
        0,
        12,
        dt
      );
      this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
        0,
        12,
        dt
      );
      if (!seq.departDoorCloseSoundPlayed && Math.abs(this.policeCruiserRig.frontDoorPivot.rotation.y) < 0.24) {
        seq.departDoorCloseSoundPlayed = true;
        this.audio.playCarDoorSound(false);
      }
      return elapsedBoard >= 2.40;
    };

    /**
     * Advances a departing vehicle smoothly along the road corridor centerline/lane
     * (never hitting buildings, curving around roundabouts, aligning heading to true velocity!).
     */
    const advanceAlongRoadCorridor = (
      pos: THREE.Vector3,
      currentYaw: number,
      speedMs: number,
      targetLaneLat: number
    ): number => {
      const c = seq.roadCorridor;
      const prevX = pos.x;
      const prevZ = pos.z;
      if (c.axis === 'z') {
        pos.z += c.dir * speedMs * dt;
        const rightSign = c.dir === -1 ? 1 : -1;
        let desiredX = c.centerCoord + rightSign * targetLaneLat;
        if (c.kind === 'main') {
          for (const rb of this.roundabouts) {
            const dz = pos.z - rb.centerZ;
            const blendR = rb.outerRadius + 6.0;
            if (Math.abs(dz) < blendR) {
              const circR = rb.innerRadius + 4.3;
              const u = dz / blendR;
              const blend = 0.5 * (1 + Math.cos(u * Math.PI));
              const sideSign = desiredX >= 0 ? 1 : -1;
              desiredX = desiredX + sideSign * blend * (circR - Math.abs(desiredX));
            }
          }
        }
        pos.x = THREE.MathUtils.damp(pos.x, desiredX, 2.4, dt);
      } else {
        pos.x += c.dir * speedMs * dt;
        const rightSign = c.dir === 1 ? 1 : -1;
        const desiredZ = c.centerCoord + rightSign * targetLaneLat;
        pos.z = THREE.MathUtils.damp(pos.z, desiredZ, 2.4, dt);
      }
      const dx = pos.x - prevX;
      const dz = pos.z - prevZ;
      if (Math.hypot(dx, dz) > 0.0008) {
        return lerpAngle(currentYaw, Math.atan2(-dx, -dz), Math.min(1, dt * 8.0));
      }
      return currentYaw;
    };

    // =========================================================================
    // BRANCH A: FULL GTA ARREST + TOW TRUCK IMPOUND (Very Grave / Traffic Crime)
    // =========================================================================
    if (seq.kind === 'arrest') {
      if (seq.arrestStage === 'intercept') {
        const dur = 1.6;
        const t = THREE.MathUtils.clamp(seq.stageTimer / dur, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        seq.cruiserPos.lerpVectors(seq.cruiserStartPos, seq.cruiserTargetPos, eased);
        const curYaw = lerpAngle(seq.roadCorridor.roadYaw, seq.cruiserYaw, eased);
        this.policeCruiserRig.root.position.copy(seq.cruiserPos);
        this.policeCruiserRig.root.rotation.set(0, curYaw, 0);
        this.policeCruiserRig.bodyGroup.rotation.x =
          t > 0.72 && t < 0.98 ? 0.045 * Math.sin(((t - 0.72) / 0.26) * Math.PI) : 0;
        const wheelSpin = (1 - eased) * 28 * dt;
        for (const w of this.policeCruiserRig.wheelSpinMeshes) w.rotation.x -= wheelSpin;

        if (t >= 1) {
          seq.arrestStage = 'officer_approach';
          seq.stageTimer = 0;
          seq.officerPos.copy(seq.cruiserFrontDoorSpot);
          this.policeOfficerRig.root.visible = true;
          this.policeOfficerRig.root.position.copy(seq.officerPos);
          if (this.policeOfficerRig.cuffsMesh) this.policeOfficerRig.cuffsMesh.visible = true;
          deployTrafficControlOfficer();
        }
      } else if (seq.arrestStage === 'officer_approach') {
        if (!seq.frontDoorSoundPlayed) {
          seq.frontDoorSoundPlayed = true;
          this.audio.playCarDoorSound(true);
        }
        const doorOpen = seq.stageTimer < 0.75;
        this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.frontDoorPivot.rotation.y,
          doorOpen ? 1.1 : 0,
          8,
          dt
        );
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
          doorOpen ? -1.1 : 0,
          8,
          dt
        );
        updateTrafficControlStanding();

        const walkT = THREE.MathUtils.clamp((seq.stageTimer - 0.35) / 1.55, 0, 1);
        seq.officerPos.lerpVectors(seq.cruiserFrontDoorSpot, seq.playerDoorSpot, walkT);
        seq.officerYaw = faceToward(seq.cruiserFrontDoorSpot, seq.playerDoorSpot);
        this.policeOfficerRig.root.position.copy(seq.officerPos);
        this.policeOfficerRig.root.rotation.y = seq.officerYaw;

        if (walkT > 0 && walkT < 1) {
          seq.walkPhase += dt * 8.2;
          animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'walk');
        } else {
          animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'idle');
        }

        if (walkT >= 1) {
          seq.arrestStage = 'open_door_pull_out';
          seq.stageTimer = 0;
          this.speakPoliceVoice(
            `Saia do veículo com as mãos visíveis! Cometeu ${seq.event.title}, infração gravíssima segundo ${seq.legalArticle}. Está detido e o seu carro vai ser rebocado.`,
            'arrest_order'
          );
        }
      } else if (seq.arrestStage === 'open_door_pull_out') {
        this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.frontDoorPivot.rotation.y,
          0,
          9,
          dt
        );
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
          0,
          9,
          dt
        );
        updateTrafficControlStanding();

        seq.officerYaw = faceToward(seq.officerPos, seq.playerSeatPos);
        this.policeOfficerRig.root.rotation.y = seq.officerYaw;
        animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'reach_door');

        if (!seq.playerDoorSoundPlayed && seq.stageTimer > 0.15) {
          seq.playerDoorSoundPlayed = true;
          this.audio.playCarDoorSound(true);
        }

        const doorProgress = THREE.MathUtils.clamp((seq.stageTimer - 0.15) / 0.75, 0, 1);
        this.playerRig.driverDoorPivot.rotation.y = -1.18 * (1 - Math.pow(1 - doorProgress, 2));

        if (seq.stageTimer >= 0.92) {
          if (!seq.cuffSoundPlayed) {
            seq.cuffSoundPlayed = true;
            this.audio.playHandcuffClick();
            this.playerRig.seatedDriver.visible = false;
            this.arrestedDriverRig.root.visible = true;
          }
          const exitT = THREE.MathUtils.clamp((seq.stageTimer - 0.92) / 1.15, 0, 1);
          seq.driverPos.lerpVectors(seq.playerSeatPos, seq.playerExitSpot, exitT);
          seq.driverYaw = faceToward(seq.playerExitSpot, seq.cruiserRearDoorSpot);
          this.arrestedDriverRig.root.position.copy(seq.driverPos);
          this.arrestedDriverRig.root.rotation.y = seq.driverYaw;
          if (exitT < 0.85) {
            seq.walkPhase += dt * 5.8;
            animateRealisticPerson(this.arrestedDriverRig, seq.walkPhase, 'cuffed_walk');
          } else {
            animateRealisticPerson(this.arrestedDriverRig, seq.walkPhase, 'cuffed_idle');
          }
        }

        if (seq.stageTimer >= 2.25) {
          seq.arrestStage = 'escort_to_cruiser';
          seq.stageTimer = 0;
        }
      } else if (seq.arrestStage === 'escort_to_cruiser') {
        updateTrafficControlStanding();
        const walkDur = 2.25;
        const t = THREE.MathUtils.clamp(seq.stageTimer / walkDur, 0, 1);

        seq.driverPos.lerpVectors(seq.playerExitSpot, seq.cruiserRearDoorSpot, t);
        const escortYaw = faceToward(seq.playerExitSpot, seq.cruiserRearDoorSpot);
        seq.driverYaw = escortYaw;
        this.arrestedDriverRig.root.position.copy(seq.driverPos);
        this.arrestedDriverRig.root.rotation.y = seq.driverYaw;

        const offTarget = seq.cruiserRearDoorSpot.clone().add(
          new THREE.Vector3(
            -Math.sin(escortYaw) * 0.65 + Math.cos(escortYaw) * 0.55,
            0,
            -Math.cos(escortYaw) * 0.65 - Math.sin(escortYaw) * 0.55
          )
        );
        seq.officerPos.lerpVectors(seq.playerDoorSpot, offTarget, t);
        seq.officerYaw = escortYaw;
        this.policeOfficerRig.root.position.copy(seq.officerPos);
        this.policeOfficerRig.root.rotation.y = seq.officerYaw;

        seq.walkPhase += dt * 7.2;
        animateRealisticPerson(this.arrestedDriverRig, seq.walkPhase, 'cuffed_walk');
        animateRealisticPerson(this.policeOfficerRig, seq.walkPhase + 0.4, 'walk');

        if (t > 0.68) {
          if (!seq.rearDoorOpenSoundPlayed) {
            seq.rearDoorOpenSoundPlayed = true;
            this.audio.playCarDoorSound(true);
          }
          this.policeCruiserRig.rearDoorPivot.rotation.y = THREE.MathUtils.damp(
            this.policeCruiserRig.rearDoorPivot.rotation.y,
            1.16,
            8,
            dt
          );
        }

        if (t >= 1) {
          seq.arrestStage = 'detain_inside';
          seq.stageTimer = 0;
        }
      } else if (seq.arrestStage === 'detain_inside') {
        updateTrafficControlStanding();
        const enterT = THREE.MathUtils.clamp(seq.stageTimer / 0.85, 0, 1);
        seq.officerYaw = faceToward(seq.officerPos, seq.cruiserRearSeatPos);
        this.policeOfficerRig.root.rotation.y = seq.officerYaw;

        if (enterT < 1) {
          seq.driverPos.lerpVectors(seq.cruiserRearDoorSpot, seq.cruiserRearSeatPos, enterT);
          this.arrestedDriverRig.root.position.set(seq.driverPos.x, -enterT * 0.22, seq.driverPos.z);
          this.arrestedDriverRig.root.rotation.y = faceToward(seq.cruiserRearDoorSpot, seq.cruiserRearSeatPos);
          animateRealisticPerson(this.arrestedDriverRig, seq.walkPhase, 'cuffed_idle');
          animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'reach_door');
        } else {
          this.arrestedDriverRig.root.visible = false;
          this.policeCruiserRig.detainedDriver.visible = true;
          animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'idle');

          this.policeCruiserRig.rearDoorPivot.rotation.y = THREE.MathUtils.damp(
            this.policeCruiserRig.rearDoorPivot.rotation.y,
            0,
            11,
            dt
          );
          if (!seq.rearDoorSlamSoundPlayed && this.policeCruiserRig.rearDoorPivot.rotation.y < 0.25) {
            seq.rearDoorSlamSoundPlayed = true;
            this.audio.playCarDoorSound(false);
          }
        }

        if (seq.stageTimer >= 1.75) {
          seq.arrestStage = 'tow_arrive';
          seq.stageTimer = 0;
          seq.departDoorOpenSoundPlayed = false;
          seq.departDoorCloseSoundPlayed = false;
          seq.towPos.copy(seq.towStartPos);
          seq.towYaw = seq.roadCorridor.roadYaw;
          this.towTruckRig.root.visible = true;
          this.towTruckRig.root.position.copy(seq.towPos);
          this.towTruckRig.root.rotation.set(0, seq.towYaw, 0);
          this.towTruckRig.bedPivot.rotation.x = 0;
          this.towTruckRig.winchCable.visible = false;
          this.speakPoliceVoice(
            'Condutor detido na viatura policial. Reboque municipal em posição para apreender e levar o veículo.',
            'tow_arrive'
          );
        }
      } else if (seq.arrestStage === 'tow_arrive') {
        // 1) Heavy-duty flatbed Tow Truck reverses strictly along the road corridor right up to player's front bumper!
        const arriveT = THREE.MathUtils.clamp(seq.stageTimer / 1.9, 0, 1);
        const eased = 1 - Math.pow(1 - arriveT, 2.5);
        seq.towPos.lerpVectors(seq.towStartPos, seq.towTargetPos, eased);
        seq.towYaw = seq.roadCorridor.roadYaw;
        this.towTruckRig.root.position.copy(seq.towPos);
        this.towTruckRig.root.rotation.set(0, seq.towYaw, 0);
        if (arriveT < 1) {
          for (const w of this.towTruckRig.wheelSpinMeshes) w.rotation.x += (1 - eased * 0.6) * 16 * dt;
        }

        // 2) Close player car's open driver door & tilt hydraulic steel flatbed down + extend winch cable
        this.playerRig.driverDoorPivot.rotation.y = THREE.MathUtils.damp(
          this.playerRig.driverDoorPivot.rotation.y,
          0,
          6,
          dt
        );
        if (seq.stageTimer > 1.7) {
          this.towTruckRig.bedPivot.rotation.x = THREE.MathUtils.damp(
            this.towTruckRig.bedPivot.rotation.x,
            0.21,
            5.5,
            dt
          );
          this.towTruckRig.winchCable.visible = true;
        }

        // 3) Meanwhile BOTH police officers realistically walk to doors -> open doors -> sit inside -> close doors!
        const boardingDone = animateRealisticDualBoarding(Math.max(0, seq.stageTimer - 0.35), seq.cruiserRearDoorSpot);
        if (boardingDone) seq.officersBackInside = true;

        if (seq.stageTimer >= 2.85 && boardingDone) {
          seq.arrestStage = 'tow_depart';
          seq.stageTimer = 0;
          seq.towSpeedMs = 0;
          seq.cruiserSpeedMs = 0;
          seq.cruiserPos.copy(seq.cruiserTargetPos);
          this.speakPoliceVoice(
            'Veículo carregado no reboque e apreendido. A seguir pela via para a esquadra com o condutor detido.',
            'tow_depart'
          );
        }
      } else if (seq.arrestStage === 'tow_depart' || seq.arrestStage === 'game_over') {
        this.policeOfficerRig.root.visible = false;
        this.trafficCopRig.root.visible = false;
        this.policeCruiserRig.frontDoorPivot.rotation.y = 0;
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y = 0;
        this.policeCruiserRig.rearDoorPivot.rotation.y = 0;
        this.playerRig.driverDoorPivot.rotation.y = 0;

        const sinTow = Math.sin(seq.towYaw);
        const cosTow = Math.cos(seq.towYaw);
        const mountedOnTarget = new THREE.Vector3(
          seq.towTargetPos.x + 1.78 * sinTow,
          1.04,
          seq.towTargetPos.z + 1.78 * cosTow
        );

        // Phase 1 (0..1.35s of tow_depart): Winch & lift player's car onto the tow truck flatbed, then level bed!
        if (seq.arrestStage === 'tow_depart' && seq.stageTimer < 1.35) {
          const loadT = THREE.MathUtils.clamp(seq.stageTimer / 1.05, 0, 1);
          const smoothLoad = loadT * loadT * (3 - 2 * loadT);
          this.playerRig.root.position.lerpVectors(seq.playerStartPos, mountedOnTarget, smoothLoad);
          const climbPitch = Math.sin(loadT * Math.PI) * 0.16;
          const alignedYaw = lerpAngle(seq.playerCarYawAtStop, seq.towYaw, smoothLoad);
          this.playerRig.root.rotation.set(climbPitch, alignedYaw, 0);

          const levelTarget = seq.stageTimer > 0.92 ? 0 : 0.21;
          this.towTruckRig.bedPivot.rotation.x = THREE.MathUtils.damp(
            this.towTruckRig.bedPivot.rotation.x,
            levelTarget,
            6.5,
            dt
          );
        } else {
          // Phase 2 (and continuously during Game Over!): BOTH Tow Truck & Police Cruiser drive smoothly down the road!
          this.towTruckRig.bedPivot.rotation.x = THREE.MathUtils.damp(
            this.towTruckRig.bedPivot.rotation.x,
            0,
            10,
            dt
          );
          seq.towSpeedMs = THREE.MathUtils.damp(seq.towSpeedMs, 12.2, 1.8, dt);
          seq.cruiserSpeedMs = THREE.MathUtils.damp(seq.cruiserSpeedMs, 13.5, 2.0, dt);

          // Advance Tow Truck along the legal right lane of the actual road corridor!
          seq.towYaw = advanceAlongRoadCorridor(seq.towPos, seq.towYaw, seq.towSpeedMs, 2.15);
          this.towTruckRig.root.position.copy(seq.towPos);
          this.towTruckRig.root.rotation.set(0, seq.towYaw, 0);
          for (const w of this.towTruckRig.wheelSpinMeshes) {
            w.rotation.x -= (seq.towSpeedMs / 0.46) * dt;
          }

          // Keep player's impounded car locked flush on the Tow Truck steel flatbed!
          const curSin = Math.sin(seq.towYaw);
          const curCos = Math.cos(seq.towYaw);
          this.playerRig.root.position.set(
            seq.towPos.x + 1.78 * curSin,
            1.04,
            seq.towPos.z + 1.78 * curCos
          );
          this.playerRig.root.rotation.set(0, seq.towYaw, 0);

          // Advance Police Patrol Cruiser smoothly along the road lane carrying the detained driver!
          seq.cruiserYaw = advanceAlongRoadCorridor(seq.cruiserPos, seq.cruiserYaw, seq.cruiserSpeedMs, -1.75);
          this.policeCruiserRig.root.position.copy(seq.cruiserPos);
          this.policeCruiserRig.root.rotation.set(0, seq.cruiserYaw, 0);
          for (const w of this.policeCruiserRig.wheelSpinMeshes) {
            w.rotation.x -= (seq.cruiserSpeedMs / 0.34) * dt;
          }

          if (seq.arrestStage === 'tow_depart' && seq.stageTimer >= 4.2) {
            seq.arrestStage = 'game_over';
            seq.stageTimer = 0;
            this.audio.setPoliceSiren(false);
          }
        }
      }

      if (seq.hudSyncedStage !== seq.arrestStage) {
        seq.hudSyncedStage = seq.arrestStage;
        this.emitHud();
      }
      return;
    }

    // =========================================================================
    // BRANCH B: TRAFFIC FINE SEQUENCE (Dual Officers -> Spoken Fine -> Realistic Boarding -> Road Departure)
    // =========================================================================
    if (seq.fineStage === 'intercept') {
      const dur = 1.35;
      const t = THREE.MathUtils.clamp(seq.stageTimer / dur, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      seq.cruiserPos.lerpVectors(seq.cruiserStartPos, seq.cruiserTargetPos, eased);
      const curYaw = lerpAngle(seq.roadCorridor.roadYaw, seq.cruiserYaw, eased);
      this.policeCruiserRig.root.position.copy(seq.cruiserPos);
      this.policeCruiserRig.root.rotation.set(0, curYaw, 0);
      const wheelSpin = (1 - eased) * 24 * dt;
      for (const w of this.policeCruiserRig.wheelSpinMeshes) w.rotation.x -= wheelSpin;

      if (t >= 1) {
        seq.fineStage = 'officer_approach';
        seq.stageTimer = 0;
        seq.officerPos.copy(seq.cruiserFrontDoorSpot);
        this.policeOfficerRig.root.visible = true;
        this.policeOfficerRig.root.position.copy(seq.officerPos);
        if (this.policeOfficerRig.ticketPadMesh) this.policeOfficerRig.ticketPadMesh.visible = true;
        deployTrafficControlOfficer();
      }
    } else if (seq.fineStage === 'officer_approach') {
      if (!seq.frontDoorSoundPlayed) {
        seq.frontDoorSoundPlayed = true;
        this.audio.playCarDoorSound(true);
      }
      const doorOpen = seq.stageTimer < 0.65;
      this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.frontDoorPivot.rotation.y,
        doorOpen ? 1.08 : 0,
        8,
        dt
      );
      this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
        doorOpen ? -1.08 : 0,
        8,
        dt
      );
      updateTrafficControlStanding();

      const walkT = THREE.MathUtils.clamp((seq.stageTimer - 0.25) / 1.35, 0, 1);
      seq.officerPos.lerpVectors(seq.cruiserFrontDoorSpot, seq.playerDoorSpot, walkT);
      // Route officer strictly around both solid vehicles so nobody clips through the body of a car!
      this.pushPersonOutsideVehicleHull(seq.officerPos, this.carX, this.carZ, this.carYaw, 1.28, 2.55);
      this.pushPersonOutsideVehicleHull(
        seq.officerPos,
        this.policeCruiserRig.root.position.x,
        this.policeCruiserRig.root.position.z,
        this.policeCruiserRig.root.rotation.y,
        1.22,
        2.58
      );
      seq.officerYaw = faceToward(seq.officerPos, seq.playerDoorSpot);
      this.policeOfficerRig.root.position.copy(seq.officerPos);
      this.policeOfficerRig.root.rotation.y = seq.officerYaw;

      if (walkT > 0 && walkT < 1) {
        seq.walkPhase += dt * 7.8;
        animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'walk');
      } else {
        animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'idle');
      }

      if (walkT >= 1) {
        seq.fineStage = 'writing_ticket';
        seq.stageTimer = 0;
        this.audio.setPoliceSiren(false);
        this.speakPoliceVoice(
          `Boa condução exige respeito às normas. Estou a lavrar uma multa por ${seq.event.title}, enquadrada em ${seq.legalArticle}, no valor de ${seq.fineAmountFormatted}.`,
          'fine_writing'
        );
      }
    } else if (seq.fineStage === 'writing_ticket') {
      this.policeCruiserRig.frontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.frontDoorPivot.rotation.y,
        0,
        9,
        dt
      );
      this.policeCruiserRig.leftFrontDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y,
        0,
        9,
        dt
      );
      updateTrafficControlStanding();
      seq.officerYaw = faceToward(seq.officerPos, seq.playerSeatPos);
      this.policeOfficerRig.root.rotation.y = seq.officerYaw;
      seq.walkPhase += dt * 2.6;
      animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'write_ticket');

      if (seq.stageTimer >= 1.55) {
        seq.fineStage = 'ticket_shown';
        seq.stageTimer = 0;
      }
    } else if (seq.fineStage === 'ticket_shown') {
      updateTrafficControlStanding();
      seq.walkPhase += dt * 1.4;
      animateRealisticPerson(this.policeOfficerRig, seq.walkPhase, 'write_ticket');
    } else if (seq.fineStage === 'officer_depart') {
      // Realistic boarding: Walk to doors -> Open doors -> Step inside seats -> Close doors -> Drive away on road!
      const boardingDone = animateRealisticDualBoarding(seq.stageTimer, seq.playerDoorSpot);
      if (boardingDone) {
        // Turn off flashing roof lights and hand cruiser off to road-following ambient departure!
        this.policeCruiserRig.redLightMat.emissiveIntensity = 0.2;
        this.policeCruiserRig.blueLightMat.emissiveIntensity = 0.2;
        this.policeCruiserRig.redGlowMesh.visible = false;
        this.policeCruiserRig.blueGlowMesh.visible = false;
        this.policeCruiserRig.sirenPointLight.intensity = 0;
        this.policeCruiserRig.frontDoorPivot.rotation.y = 0;
        this.policeCruiserRig.leftFrontDoorPivot.rotation.y = 0;

        this.departingCruiser = {
          active: true,
          x: this.policeCruiserRig.root.position.x,
          z: this.policeCruiserRig.root.position.z,
          yaw: this.policeCruiserRig.root.rotation.y,
          speedMs: 0.5,
          corridor: seq.roadCorridor,
          distanceTraveled: 0,
        };
        this.hazardLights = false;
        this.policeSeq = null;
        this.policeCooldown = 6.0;
        this.emitHud();
        return;
      }
    }

    if (seq.hudSyncedStage !== seq.fineStage) {
      seq.hudSyncedStage = seq.fineStage;
      this.emitHud();
    }
  }

  private updatePlayerPhysics(dt: number): void {
    const accelPressed = this.keys.up || this.touchControls.up;
    const brakePressed = this.keys.down || this.touchControls.down;
    const leftPressed = this.keys.left || this.touchControls.left;
    const rightPressed = this.keys.right || this.touchControls.right;

    const maxForwardMs = 112 / 3.6;
    const maxReverseMs = -18 / 3.6;

    // Smooth progressive pedal ramp so short presses accelerate gently and predictably
    if (accelPressed && !this.keys.handbrake) {
      this.throttleLevel = Math.min(1, this.throttleLevel + dt * 1.55);
    } else {
      this.throttleLevel = Math.max(0, this.throttleLevel - dt * 4.5);
    }

    if (brakePressed || this.keys.handbrake) {
      this.brakeLevel = Math.min(1, this.brakeLevel + dt * 3.8);
    } else {
      this.brakeLevel = Math.max(0, this.brakeLevel - dt * 5.0);
    }

    const throttle = this.throttleLevel;
    let braking = this.brakeLevel;

    if (this.keys.handbrake) {
      braking = 1;
      const decel = 15.5 * dt;
      if (Math.abs(this.speedMs) <= decel) this.speedMs = 0;
      else this.speedMs -= Math.sign(this.speedMs) * decel;
    } else if (accelPressed) {
      // Realistic driving-school sedan acceleration curve (0->50 km/h in ~5.5s, easy urban control)
      const maxAccel = this.speedMs < 8.5 ? 3.2 : this.speedMs < 16.5 ? 2.3 : 1.85;
      const effectiveAccel = maxAccel * (0.32 + 0.68 * this.throttleLevel);
      this.speedMs = Math.min(maxForwardMs, this.speedMs + effectiveAccel * dt);
    } else if (brakePressed) {
      if (this.speedMs > 0.35) {
        const brakeDecel = (5.5 + 8.5 * this.brakeLevel) * dt;
        this.speedMs = Math.max(0, this.speedMs - brakeDecel);
      } else {
        this.speedMs = Math.max(maxReverseMs, this.speedMs - 3.2 * dt);
      }
    } else {
      // Natural engine braking & rolling resistance when lifting off the accelerator
      const drag = (1.85 + 0.035 * Math.abs(this.speedMs)) * dt;
      if (Math.abs(this.speedMs) <= drag) this.speedMs = 0;
      else this.speedMs -= Math.sign(this.speedMs) * drag;
    }

    // Check if player is currently in or approaching a Roundabout (2D distance check!)
    const activeRb = this.getActiveRoundabout(this.carX, this.carZ, 4.5);

    // Smooth, natural 360-degree Ackermann-style steering everywhere on the road network!
    const targetSteer = (leftPressed ? 1 : 0) - (rightPressed ? 1 : 0);
    this.steerInput = THREE.MathUtils.damp(this.steerInput, targetSteer, 10.5, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speedMs) / 2.3, 0, 1);
    const highSpeedDamp = 1 / (1 + Math.abs(this.speedMs) * 0.052);
    const dirSign = this.speedMs >= -0.05 ? 1 : -1;
    const turnGain = activeRb ? 2.05 : 1.92;
    const yawRate = this.steerInput * turnGain * speedFactor * highSpeedDamp * dirSign;

    // Free full 360-degree steering so player can turn onto ANY roundabout exit, crossroad, or entroncamento!
    this.carYaw += yawRate * dt;
    if (this.carYaw > Math.PI) this.carYaw -= Math.PI * 2;
    if (this.carYaw < -Math.PI) this.carYaw += Math.PI * 2;

    // Gentle straight-lane self-centering ONLY when driving nearly straight along a cardinal road axis with no steer input
    if (!activeRb && Math.abs(targetSteer) < 0.05 && Math.abs(this.speedMs) > 2.0) {
      const cardinals = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
      let nearestAxis = 0;
      let bestDiff = Infinity;
      for (const c of cardinals) {
        const diff = Math.abs(lerpAngle(this.carYaw, c, 1) - this.carYaw);
        if (diff < bestDiff) {
          bestDiff = diff;
          nearestAxis = c;
        }
      }
      if (bestDiff < 0.16) {
        this.carYaw = lerpAngle(this.carYaw, nearestAxis, Math.min(1, dt * 3.8));
      }
    }

    // Integrate world position (forward is -Z when yaw = 0)
    const vx = -Math.sin(this.carYaw) * this.speedMs;
    const vz = -Math.cos(this.carYaw) * this.speedMs;

    this.carX += vx * dt;
    this.carZ += vz * dt;

    // Road-Network Physical Curb Constraints (Main Boulevard + Roundabouts + Side Arms + Parallel Ring Boulevards!)
    const rbHit = this.getActiveRoundabout(this.carX, this.carZ, 0.5);
    if (rbHit) {
      const dx = this.carX;
      const dz = this.carZ - rbHit.centerZ;
      const dist = Math.hypot(dx, dz);
      const minIslandDist = rbHit.innerRadius + 1.05;
      if (dist < minIslandDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.carX = nx * minIslandDist;
        this.carZ = rbHit.centerZ + nz * minIslandDist;
        // Gently guide nose along tangent instead of crab-sliding against the island curb
        const tangentYaw = Math.atan2(-nz, nx);
        this.carYaw = lerpAngle(this.carYaw, tangentYaw, Math.min(1, dt * 6));
        this.speedMs *= 0.94;
      }
    }

    const onMainRoad = Math.abs(this.carX) <= this.roadWidth / 2 + 0.95;
    const onEastRing = Math.abs(this.carX - SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 0.85;
    const onWestRing = Math.abs(this.carX + SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 0.85;
    const onSideArm = this.sideRoads.some(
      (sr) =>
        this.carX >= sr.minX - 0.6 &&
        this.carX <= sr.maxX + 0.6 &&
        Math.abs(this.carZ - sr.z) <= sr.halfWidth + 0.75
    );
    const onRoundaboutRing =
      rbHit !== null &&
      Math.hypot(this.carX, this.carZ - rbHit.centerZ) <= rbHit.outerRadius - 0.85;
    const activeLayby = this.getParkingPocketAt(this.carX, this.carZ, 0);
    const onParkingBay =
      activeLayby !== null &&
      this.carX <= activeLayby.bayCenterX + activeLayby.bayWidth / 2 - 0.65;

    const onAnyRoadSurface =
      onMainRoad || onEastRing || onWestRing || onSideArm || onRoundaboutRing || onParkingBay;
    this.isCarOffRoad = !onAnyRoadSurface;

    // Free Off-Road Driving across grass between roads! Apply realistic grass rolling drag
    // instead of invisible road walls so the player can cross fields to reach any other avenue.
    if (this.isCarOffRoad) {
      const grassMaxSpeed = 14.5; // ~52 km/h natural top speed on uneven grass
      if (Math.abs(this.speedMs) > grassMaxSpeed) {
        this.speedMs = THREE.MathUtils.damp(this.speedMs, Math.sign(this.speedMs) * grassMaxSpeed, 3.2, dt);
      } else {
        this.speedMs *= Math.max(0.85, 1 - 0.45 * dt);
      }
    }

    // Solid building wall deflection so off-road exploration never clips through structures
    const carRadius = 1.45;
    for (const box of this.buildingColliders) {
      if (
        this.carX + carRadius > box.minX &&
        this.carX - carRadius < box.maxX &&
        this.carZ + carRadius > box.minZ &&
        this.carZ - carRadius < box.maxZ
      ) {
        const pushLeft = this.carX + carRadius - box.minX;
        const pushRight = box.maxX - (this.carX - carRadius);
        const pushFront = this.carZ + carRadius - box.minZ;
        const pushBack = box.maxZ - (this.carZ - carRadius);
        const minPush = Math.min(pushLeft, pushRight, pushFront, pushBack);
        if (minPush === pushLeft) this.carX -= pushLeft;
        else if (minPush === pushRight) this.carX += pushRight;
        else if (minPush === pushFront) this.carZ -= pushFront;
        else this.carZ += pushBack;
        this.speedMs *= 0.72;
      }
    }

    // Solid physical vehicle-to-vehicle collision resolution EVERY frame (cars NEVER pass through each other!)
    this.resolvePhysicalVehicleCollisions();

    // Keep within expansive valley terrain bounds (between East & West mountain ranges)
    if (this.carX > 122) {
      this.carX = 122;
      this.speedMs *= 0.85;
    } else if (this.carX < -122) {
      this.carX = -122;
      this.speedMs *= 0.85;
    }
    if (this.carZ > 18) {
      this.carZ = 18;
      this.speedMs *= 0.85;
    }
    if (this.carZ < -this.route.lengthM - 55) {
      this.carZ = -this.route.lengthM - 55;
      this.speedMs *= 0.85;
    }

    // Suspension pitch, roll & subtle uneven-turf off-road vibration
    const grassBump = this.isCarOffRoad ? Math.sin(this.elapsedSec * 19 + this.carX * 2) * Math.min(1, Math.abs(this.speedMs) / 6) * 0.015 : 0;
    const grassVertical = this.isCarOffRoad ? Math.abs(Math.sin(this.elapsedSec * 15)) * Math.min(1, Math.abs(this.speedMs) / 7) * 0.045 - 0.03 : 0;
    const targetPitch = (braking > 0 && this.speedMs > 1 ? -0.028 : throttle > 0 ? 0.016 : 0) + grassBump;
    const targetRoll = -this.steerInput * Math.min(Math.abs(this.speedMs) / 20, 1) * 0.045 + grassBump * 0.8;
    this.pitchAngle = THREE.MathUtils.damp(this.pitchAngle, targetPitch, 8, dt);
    this.rollAngle = THREE.MathUtils.damp(this.rollAngle, targetRoll, 9, dt);

    // Update 3D player vehicle rig
    this.playerRig.root.position.set(this.carX, grassVertical, this.carZ);
    this.playerRig.root.rotation.y = this.carYaw;
    this.playerRig.bodyGroup.rotation.x = this.pitchAngle;
    this.playerRig.bodyGroup.rotation.z = this.rollAngle;

    const visualWheelSteer = this.steerInput * 0.42;
    this.playerRig.frontWheelPivots[0].rotation.y = visualWheelSteer;
    this.playerRig.frontWheelPivots[1].rotation.y = visualWheelSteer;
    this.playerRig.steeringWheelMesh.rotation.z = this.steerInput * 1.65;

    this.wheelSpinAngle -= (this.speedMs / 0.34) * dt;
    for (const w of this.playerRig.wheelSpinMeshes) {
      w.rotation.x = this.wheelSpinAngle;
    }

    this.playerRig.brakeLightMat.emissiveIntensity = braking > 0 || this.keys.handbrake ? 3.4 : 0.42;
    this.playerRig.reverseLightMat.emissiveIntensity = this.speedMs < -0.2 ? 2.4 : 0.0;

    const kmh = Math.abs(this.speedMs) * 3.6;
    const rpmRatio = this.computeRpmRatio(kmh);
    this.audio.updateEngine(kmh, rpmRatio, throttle, this.phase === 'driving');
  }

  private updateBlinkers(dt: number): void {
    if (this.blinkerLeft || this.blinkerRight || this.hazardLights) {
      this.blinkerTimer += dt;
      if (this.blinkerTimer >= 0.42) {
        this.blinkerTimer -= 0.42;
        this.blinkerPulseOn = !this.blinkerPulseOn;
        if (this.phase === 'driving') {
          this.audio.playBlinkerClick(this.blinkerPulseOn);
        }
      }
    } else {
      this.blinkerPulseOn = false;
      this.blinkerTimer = 0;
    }

    const intensity = this.blinkerPulseOn ? 3.6 : 0.0;
    this.playerRig.leftBlinkerMat.emissiveIntensity =
      this.blinkerLeft || this.hazardLights ? intensity : 0;
    this.playerRig.rightBlinkerMat.emissiveIntensity =
      this.blinkerRight || this.hazardLights ? intensity : 0;
  }

  /**
   * Real-time Centralized AI Traffic Priority Manager:
   * Evaluates traffic lights (semáforos), STOP signs (sinais de STOP),
   * Evaluates real-time crosswalk pedestrian priority for an AI vehicle across ALL pedestrians on every
   * crosswalk (1+1 and 2+2 multi-lane roads), scaling braking distance to vehicle speed and adding
   * direct forward-bumper emergency protection so AI vehicles NEVER drive into or through pedestrians!
   */
  private evaluateCrosswalkYieldForAi(
    ai: AiCarInstance,
    travelDirZ: -1 | 1,
    currentLimitMs: number
  ): { maxSpeedMs: number; waiting: boolean; mustYield: boolean } {
    let maxSpeedMs = currentLimitMs;
    let waiting = false;
    let mustYield = false;

    const roadHalfW = this.roadWidth / 2;
    const carHalfLen = ai.rig.length * 0.5;
    const carHalfW = ai.rig.width * 0.5;
    // Dynamic braking distance + safety margin so fast AI cars stop cleanly BEFORE the zebra stripes
    const brakingDist = Math.max(8.5, (ai.speedMs * ai.speedMs) / 13.0);
    const stopLineOffset = 3.4 + carHalfLen;

    for (const cw of this.crosswalks) {
      const dAhead = travelDirZ === -1 ? ai.z - cw.z : cw.z - ai.z;
      if (dAhead < -6 || dAhead > stopLineOffset + brakingDist + 24) continue;

      let pedCrossingOrStepping = false;
      for (const actor of cw.pedestrians) {
        if (actor.state === 'crossing' && Math.abs(actor.x) <= roadHalfW + 1.55) {
          pedCrossingOrStepping = true;
        }
        // Direct forward-bumper emergency brake if ANY pedestrian is directly ahead of this vehicle
        const dPed = travelDirZ === -1 ? ai.z - actor.z : actor.z - ai.z;
        const dxPed = Math.abs(actor.x - ai.x);
        if (dPed > carHalfLen - 0.45 && dPed < carHalfLen + 8.5 && dxPed < carHalfW + 1.55) {
          maxSpeedMs = 0;
          waiting = true;
          mustYield = true;
        }
      }

      if (pedCrossingOrStepping) {
        const hardStopFar = stopLineOffset + Math.max(10.5, brakingDist + 3.2);
        const slowDownFar = hardStopFar + 14.0;
        if (dAhead > stopLineOffset - 1.4 && dAhead < hardStopFar) {
          maxSpeedMs = 0;
          waiting = true;
          mustYield = true;
        } else if (dAhead >= hardStopFar && dAhead < slowDownFar) {
          const ratio = (dAhead - hardStopFar) / (slowDownFar - hardStopFar);
          maxSpeedMs = Math.min(maxSpeedMs, Math.max(2.2, currentLimitMs * ratio));
          mustYield = true;
        }
      }
    }

    return { maxSpeedMs, waiting, mustYield };
  }

  /**
   * yield / right-hand priority (cedência de passagem e prioridade à direita) at junctions & side roads,
   * crosswalk pedestrian priority, and roundabout circulation priority (regra A33a) for EVERY AI vehicle.
   */
  private evaluateAiTrafficPriority(
    ai: AiCarInstance,
    dt: number,
    baseLimitMs: number
  ): AiTrafficPriorityDecision {
    let maxSpeedMs = baseLimitMs;
    let waitingAtSignalOrPed = false;
    let mustYield = false;
    let desiredBlinker: 'none' | 'left' | 'right' | 'hazard' = 'none';
    let urgentHornNeeded = false;

    const twoPi = Math.PI * 2;
    const isPlayerActive = this.phase === 'driving';

    // Helper: check if any vehicle is already physically inside a rectangular intersection box
    const isIntersectionBoxOccupied = (
      boxX: number,
      boxZ: number,
      halfX: number,
      halfZ: number
    ): boolean => {
      if (
        isPlayerActive &&
        Math.abs(this.carX - boxX) < halfX &&
        Math.abs(this.carZ - boxZ) < halfZ
      ) {
        return true;
      }
      for (const other of this.aiCars) {
        if (other === ai) continue;
        if (Math.abs(other.x - boxX) < halfX && Math.abs(other.z - boxZ) < halfZ) {
          return true;
        }
      }
      return false;
    };

    // Helper: real-time angular upstream conflict check inside a roundabout (counter-clockwise circulation)
    const hasRoundaboutUpstreamConflict = (
      rb: RoundaboutCheckpoint,
      entryAngleRad: number
    ): boolean => {
      const checkCirculating = (vx: number, vz: number): boolean => {
        const dist = Math.hypot(vx, vz - rb.centerZ);
        if (dist > rb.outerRadius - 0.35 || dist < rb.innerRadius - 1.2) return false;
        const vehAngle = Math.atan2(vx, vz - rb.centerZ);
        // Counter-clockwise upstream arc approaching entryAngleRad from the LEFT
        const upstreamDiff = (((entryAngleRad - vehAngle) % twoPi) + twoPi) % twoPi;
        return upstreamDiff > 0.04 && upstreamDiff < 1.68;
      };

      if (isPlayerActive && checkCirculating(this.carX, this.carZ)) {
        return true;
      }
      for (const other of this.aiCars) {
        if (other === ai) continue;
        if (other.lane === 'roundabout' && other.rbCenterZ === rb.centerZ) {
          if (checkCirculating(other.x, other.z)) return true;
        } else if (Math.abs(other.z - rb.centerZ) < rb.outerRadius + 1.0) {
          if (checkCirculating(other.x, other.z)) return true;
        }
      }
      return false;
    };

    if (ai.lane === 'same') {
      // 1. Semáforos (Northbound -Z)
      for (const tl of this.trafficLights) {
        const d = ai.z - tl.z;
        if (d > 1.2 && d < 17.5 && tl.state !== 'green') {
          maxSpeedMs = 0;
          waitingAtSignalOrPed = true;
          mustYield = true;
        } else if (d >= 17.5 && d < 28 && tl.state === 'amber') {
          maxSpeedMs = Math.min(maxSpeedMs, 5.2);
        }
      }

      // 2. Sinais de STOP (Northbound -Z): mandatory full stop + cross-traffic & box clearance
      for (const st of this.stops) {
        const d = ai.z - st.z;
        if (d > 0.8 && d < 15.0) {
          if (ai.clearedStopId !== st.id) {
            const boxZ = st.z - 6.8;
            const crossApproaching = this.aiCars.some(
              (o) =>
                o !== ai &&
                o.lane === 'cross' &&
                Math.abs(o.z - boxZ) < 6.5 &&
                ((o.crossDir === 1 && o.x > -20 && o.x < 7.5) ||
                  (o.crossDir === -1 && o.x < 20 && o.x > -7.5))
            );
            const boxBusy = isIntersectionBoxOccupied(0, boxZ, 5.4, 4.6);
            if (d < 6.6) {
              maxSpeedMs = 0;
              mustYield = true;
              if (ai.speedMs < 0.85) {
                ai.stopPauseTimer = (ai.stopPauseTimer ?? 0) + dt;
                if (ai.stopPauseTimer >= 1.05 && !crossApproaching && !boxBusy) {
                  ai.clearedStopId = st.id;
                  ai.stopPauseTimer = 0;
                  maxSpeedMs = Math.min(baseLimitMs, 7.6);
                  mustYield = false;
                }
              }
            } else {
              maxSpeedMs = Math.min(maxSpeedMs, 5.0);
            }
          }
        } else if (ai.clearedStopId === st.id && d < -12) {
          ai.clearedStopId = undefined;
        }
      }

      // 3. Passadeiras (ALL pedestrians across full road width + speed-scaled braking distance + bumper protection)
      const cwYieldSame = this.evaluateCrosswalkYieldForAi(ai, -1, maxSpeedMs);
      maxSpeedMs = Math.min(maxSpeedMs, cwYieldSame.maxSpeedMs);
      if (cwYieldSame.waiting) waitingAtSignalOrPed = true;
      if (cwYieldSame.mustYield) mustYield = true;

      // 4. Entroncamentos e Cruzamentos (Cedência de Passagem / Prioridade à Direita)
      for (const jn of this.junctions) {
        const dAhead = ai.z - jn.z;
        if (dAhead > 1.8 && dAhead < 17.0) {
          if (jn.priorityFromRight) {
            const rightCarApproaching = this.aiCars.some(
              (o) =>
                o !== ai &&
                o.lane === 'junction_right' &&
                o.junctionId === jn.id &&
                o.junctionActive &&
                o.x > -3.5 &&
                o.x < 18.0 &&
                Math.abs(o.z - jn.z) < 6.0
            );
            const playerFromRight =
              isPlayerActive &&
              this.carX > 3.6 &&
              this.carX < 18.5 &&
              Math.abs(this.carZ - jn.z) < 5.5;
            if (rightCarApproaching || playerFromRight) {
              maxSpeedMs = 0;
              mustYield = true;
            }
          }
          // Defensive check: never ram a vehicle already occupying the junction box
          if (dAhead < 10.5 && isIntersectionBoxOccupied(0, jn.z, 4.8, 4.4)) {
            const blockerIsNotAheadSameLane = this.aiCars.some(
              (o) =>
                o !== ai &&
                (o.lane === 'junction_right' || o.lane === 'junction_left' || o.lane === 'cross') &&
                Math.abs(o.x) < 5.2 &&
                Math.abs(o.z - jn.z) < 4.8
            );
            if (blockerIsNotAheadSameLane) {
              maxSpeedMs = 0;
              mustYield = true;
            }
          }
        }
      }

      // 5. Rotundas (Regra A33a: quem circula na rotunda tem prioridade absoluta)
      for (const rb of this.roundabouts) {
        const entryZ = rb.centerZ + rb.outerRadius;
        const distToEntry = ai.z - entryZ;
        if (distToEntry > 0.4 && distToEntry < 13.5) {
          if (hasRoundaboutUpstreamConflict(rb, 0)) {
            maxSpeedMs = 0;
            mustYield = true;
          } else {
            maxSpeedMs = Math.min(maxSpeedMs, 6.8);
          }
        }
        // Signal RIGHT when exiting roundabout back onto the main avenue
        if (ai.z < rb.centerZ + 2.0 && ai.z > rb.centerZ - rb.outerRadius - 5.0) {
          desiredBlinker = 'right';
        }
      }
    } else if (ai.lane === 'oncoming') {
      // 1. Semáforos (Southbound +Z)
      for (const tl of this.trafficLights) {
        const crossNorthZ = tl.gantryZ - 14.5;
        const d = crossNorthZ - ai.z;
        if (d > 1.2 && d < 17.5 && tl.state !== 'green') {
          maxSpeedMs = 0;
          waitingAtSignalOrPed = true;
          mustYield = true;
        } else if (d >= 17.5 && d < 28 && tl.state === 'amber') {
          maxSpeedMs = Math.min(maxSpeedMs, 5.2);
        }
      }

      // 2. Sinais de STOP (Southbound +Z)
      for (const st of this.stops) {
        const northStopZ = st.z - 13.0;
        const d = northStopZ - ai.z;
        if (d > 0.8 && d < 15.0) {
          if (ai.clearedStopId !== st.id) {
            const boxZ = st.z - 6.8;
            const crossApproaching = this.aiCars.some(
              (o) =>
                o !== ai &&
                o.lane === 'cross' &&
                Math.abs(o.z - boxZ) < 6.5 &&
                ((o.crossDir === 1 && o.x > -20 && o.x < 7.5) ||
                  (o.crossDir === -1 && o.x < 20 && o.x > -7.5))
            );
            const boxBusy = isIntersectionBoxOccupied(0, boxZ, 5.4, 4.6);
            if (d < 6.2) {
              maxSpeedMs = 0;
              mustYield = true;
              if (ai.speedMs < 0.85) {
                ai.stopPauseTimer = (ai.stopPauseTimer ?? 0) + dt;
                if (ai.stopPauseTimer >= 1.05 && !crossApproaching && !boxBusy) {
                  ai.clearedStopId = st.id;
                  ai.stopPauseTimer = 0;
                  maxSpeedMs = Math.min(baseLimitMs, 7.6);
                  mustYield = false;
                }
              }
            } else {
              maxSpeedMs = Math.min(maxSpeedMs, 5.0);
            }
          }
        } else if (ai.clearedStopId === st.id && d < -12) {
          ai.clearedStopId = undefined;
        }
      }

      // 3. Passadeiras (Southbound +Z: ALL pedestrians across full road width + speed-scaled braking distance)
      const cwYieldOncoming = this.evaluateCrosswalkYieldForAi(ai, 1, maxSpeedMs);
      maxSpeedMs = Math.min(maxSpeedMs, cwYieldOncoming.maxSpeedMs);
      if (cwYieldOncoming.waiting) waitingAtSignalOrPed = true;
      if (cwYieldOncoming.mustYield) mustYield = true;

      // 4. Entroncamentos e Cruzamentos (Southbound +Z: right side is -X!)
      for (const jn of this.junctions) {
        const dAhead = jn.z - ai.z;
        if (dAhead > 1.8 && dAhead < 17.0) {
          const leftSideEntering = this.aiCars.some(
            (o) =>
              o !== ai &&
              o.lane === 'junction_left' &&
              o.junctionId === jn.id &&
              o.x > -7.2 &&
              o.x < 1.5 &&
              Math.abs(o.z - jn.z) < 5.5
          );
          const rightCarInsideBox = this.aiCars.some(
            (o) =>
              o !== ai &&
              o.lane === 'junction_right' &&
              o.junctionId === jn.id &&
              o.junctionActive &&
              o.x > -5.5 &&
              o.x < 5.5 &&
              Math.abs(o.z - jn.z) < 5.2
          );
          const playerFromWest =
            isPlayerActive &&
            this.carX < -3.6 &&
            this.carX > -17.0 &&
            Math.abs(this.carZ - jn.z) < 5.5;
          if (leftSideEntering || rightCarInsideBox || (jn.priorityFromRight && playerFromWest)) {
            maxSpeedMs = 0;
            mustYield = true;
          }
        }
      }

      // 5. Rotundas (North entry angle = Math.PI)
      for (const rb of this.roundabouts) {
        const northEntryZ = rb.centerZ - rb.outerRadius;
        const distToEntry = northEntryZ - ai.z;
        if (distToEntry > 0.4 && distToEntry < 13.5) {
          if (hasRoundaboutUpstreamConflict(rb, Math.PI)) {
            maxSpeedMs = 0;
            mustYield = true;
          } else {
            maxSpeedMs = Math.min(maxSpeedMs, 6.8);
          }
        }
        if (ai.z > rb.centerZ - 2.0 && ai.z < rb.centerZ + rb.outerRadius + 5.0) {
          desiredBlinker = 'right';
        }
      }
    } else if (ai.lane === 'cross') {
      const dir = ai.crossDir ?? 1;
      // 1. Semáforos: cross-street ONLY has green when main avenue is RED
      for (const tl of this.trafficLights) {
        const intersectZ = tl.gantryZ - 6.5;
        if (Math.abs(ai.z - intersectZ) < 6.0) {
          const distToBox = dir > 0 ? -6.8 - ai.x : ai.x - 6.8;
          if (distToBox > 0.5 && distToBox < 15.5 && tl.state !== 'red') {
            maxSpeedMs = 0;
            waitingAtSignalOrPed = true;
            mustYield = true;
          }
        }
      }

      // 2. Defensive yield if a main-road vehicle or player illegally entered the intersection box
      const distToMainEdge = dir > 0 ? -5.8 - ai.x : ai.x - 5.8;
      if (distToMainEdge > 0.2 && distToMainEdge < 11.5) {
        const playerInBox =
          isPlayerActive && Math.abs(this.carX) < 5.6 && Math.abs(this.carZ - ai.z) < 5.2;
        const mainCarInBox = this.aiCars.some(
          (o) =>
            o !== ai &&
            (o.lane === 'same' || o.lane === 'oncoming') &&
            Math.abs(o.x) < 5.6 &&
            Math.abs(o.z - ai.z) < 5.2
        );
        if (playerInBox || mainCarInBox) {
          maxSpeedMs = 0;
          mustYield = true;
          if (playerInBox && ai.speedMs > 2.2) {
            urgentHornNeeded = true;
          }
        }
      }
    } else if (ai.lane === 'roundabout' && ai.rbCenterZ !== undefined && ai.rbRadius !== undefined) {
      // Circulating inside roundabout: absolute right-of-way over entering traffic; signal LEFT while circulating
      desiredBlinker = 'left';
      const cz = ai.rbCenterZ;
      const curAngle = ai.rbAngle ?? 0;

      // Only yield/brake if player or another vehicle is ALREADY inside the circular carriageway directly ahead
      if (isPlayerActive) {
        const playerDistFromCenter = Math.hypot(this.carX, this.carZ - cz);
        if (playerDistFromCenter <= ai.rbRadius + 2.4) {
          const pAngle = Math.atan2(this.carX, this.carZ - cz);
          const angAhead = (((pAngle - curAngle) % twoPi) + twoPi) % twoPi;
          if (angAhead > 0.05 && angAhead < 0.78) {
            if (angAhead < 0.36) {
              maxSpeedMs = 0;
              mustYield = true;
              if (ai.speedMs > 2.0) urgentHornNeeded = true;
            } else {
              maxSpeedMs = Math.min(maxSpeedMs, baseLimitMs * ((angAhead - 0.36) / 0.42));
            }
          }
        }
      }
    } else if (ai.lane === 'junction_right' && ai.junctionId) {
      const jn = this.junctions.find((j) => j.id === ai.junctionId);
      if (jn) {
        const inApproachZone = ai.x > 5.4 && ai.x < 15.5 && Math.abs(ai.z - jn.z) < 6.0;
        if (ai.x > -4.0 && ai.x < 18.0 && Math.abs(ai.z - jn.z) < 6.0) {
          desiredBlinker = jn.kind === 't_right' ? 'left' : 'none';
        }
        if (inApproachZone) {
          // Oncoming southbound traffic comes from junction_right's RIGHT side (-Z) -> yield to oncoming!
          const oncomingClose = this.aiCars.some(
            (o) =>
              o !== ai &&
              o.lane === 'oncoming' &&
              jn.z - o.z > -3.5 &&
              jn.z - o.z < 20.0 &&
              o.speedMs > 1.2
          );
          if (oncomingClose) {
            maxSpeedMs = 0;
            mustYield = true;
          }
          // If this junction does NOT grant right-hand priority to side arm, also yield to northbound main traffic & player
          if (!jn.priorityFromRight) {
            const mainTrafficClose = this.aiCars.some(
              (o) =>
                o !== ai &&
                o.lane === 'same' &&
                o.z - jn.z > -3.5 &&
                o.z - jn.z < 24.0
            );
            const playerClose =
              isPlayerActive &&
              Math.abs(this.carX) < 6.0 &&
              Math.abs(this.carZ - jn.z) < 24.0;
            if (mainTrafficClose || playerClose) {
              maxSpeedMs = 0;
              mustYield = true;
            }
          }
        }
        // Emergency avoidance + urgent horn if player cuts across our path inside the junction
        const playerBlocking =
          isPlayerActive &&
          Math.abs(this.carZ - ai.z) < 2.7 &&
          this.carX < ai.x &&
          ai.x - this.carX < 7.2 &&
          Math.abs(ai.z - jn.z) < 5.5;
        if (playerBlocking) {
          maxSpeedMs = 0;
          mustYield = true;
          if (ai.speedMs > 2.0) urgentHornNeeded = true;
        }
        // Once merged onto southbound main avenue, also obey all pedestrian crosswalks!
        if (Math.abs(ai.x) < this.roadWidth / 2 + 1.5 && ai.z > jn.z + 2.0) {
          const cwYieldJn = this.evaluateCrosswalkYieldForAi(ai, 1, maxSpeedMs);
          maxSpeedMs = Math.min(maxSpeedMs, cwYieldJn.maxSpeedMs);
          if (cwYieldJn.waiting) waitingAtSignalOrPed = true;
          if (cwYieldJn.mustYield) mustYield = true;
        }
      }
    } else if (ai.lane === 'junction_left' && ai.junctionId) {
      const jn = this.junctions.find((j) => j.id === ai.junctionId);
      if (jn) {
        const atYieldLine = ai.x <= -5.2 && Math.abs(ai.z - jn.z) < 6.0;
        if (atYieldLine || ai.z < jn.z + 10) {
          desiredBlinker = 'right';
        }
        if (atYieldLine) {
          // Must yield to ALL main-road traffic (oncoming southbound, same northbound, and player) before turning right onto main avenue!
          const oncomingConflict = this.aiCars.some(
            (o) =>
              o !== ai &&
              o.lane === 'oncoming' &&
              jn.z - o.z > -6.0 &&
              jn.z - o.z < 28.0
          );
          const sameConflict = this.aiCars.some(
            (o) =>
              o !== ai &&
              o.lane === 'same' &&
              o.z - jn.z > -4.0 &&
              o.z - jn.z < 18.0
          );
          const playerConflict =
            isPlayerActive &&
            Math.abs(this.carX) < 7.2 &&
            Math.abs(this.carZ - jn.z) < 28.0;
          if (oncomingConflict || sameConflict || playerConflict) {
            maxSpeedMs = 0;
            mustYield = true;
          }
        }
      }
    } else if (ai.lane === 'ring_north' || ai.lane === 'ring_south') {
      const travelDir: 1 | -1 = ai.lane === 'ring_north' ? -1 : 1;
      // 1. Obey side-road STOP signs along the ring boulevard
      for (const st of this.sideStops) {
        if (st.axis !== 'z' || st.dir !== travelDir) continue;
        if (Math.abs(ai.x - st.x) > 5.5) continue;
        const d = travelDir === -1 ? ai.z - st.z : st.z - ai.z;
        if (d > 0.6 && d < 13.5) {
          if (ai.clearedStopId !== st.id) {
            const crossBusy = isIntersectionBoxOccupied(ai.x, st.z + travelDir * 5.2, 7.5, 5.2);
            if (d < 5.5) {
              maxSpeedMs = 0;
              mustYield = true;
              if (ai.speedMs < 0.85) {
                ai.stopPauseTimer = (ai.stopPauseTimer ?? 0) + dt;
                if (ai.stopPauseTimer >= 1.0 && !crossBusy) {
                  ai.clearedStopId = st.id;
                  ai.stopPauseTimer = 0;
                  maxSpeedMs = Math.min(baseLimitMs, 7.2);
                  mustYield = false;
                }
              }
            } else {
              maxSpeedMs = Math.min(maxSpeedMs, 5.0);
            }
          }
        } else if (ai.clearedStopId === st.id && d < -11) {
          ai.clearedStopId = undefined;
        }
      }

      // 2. Yield to vehicles crossing or approaching from the right at side-road intersections
      for (const sr of this.sideRoads) {
        if (ai.x < sr.minX - 6.0 || ai.x > sr.maxX + 6.0) continue;
        const dAhead = travelDir === -1 ? ai.z - sr.z : sr.z - ai.z;
        if (dAhead > 1.8 && dAhead < 14.0) {
          const rightSideSign = travelDir === -1 ? 1 : -1;
          const playerFromRightOrInBox =
            isPlayerActive &&
            Math.abs(this.carZ - sr.z) < sr.halfWidth + 1.4 &&
            ((Math.abs(this.carX - ai.x) < 6.5) ||
              ((this.carX - ai.x) * rightSideSign > 1.0 && (this.carX - ai.x) * rightSideSign < 15.0));
          const aiCrossInBox = this.aiCars.some(
            (o) =>
              o !== ai &&
              (o.lane === 'cross' || o.lane === 'junction_right') &&
              Math.abs(o.z - sr.z) < sr.halfWidth + 1.5 &&
              Math.abs(o.x - ai.x) < 12.0
          );
          if (playerFromRightOrInBox || aiCrossInBox) {
            maxSpeedMs = 0;
            mustYield = true;
          }
        }
      }
    }

    return {
      maxSpeedMs,
      waitingAtSignalOrPed,
      mustYield,
      desiredBlinker,
      urgentHornNeeded,
    };
  }

  private updateWorldActors(dt: number, elapsed: number): void {
    // 0. Departing Police Cruiser after fine dismissal drives naturally down the road into the distance
    this.updateDepartingPoliceVehicles(dt);

    // 0b. Living Scenery: GPU foliage/grass wind shader, drifting sky clouds & soaring coastal birds
    this.windTimeUniform.value = elapsed;
    if (this.skyMat.uniforms.uTime) {
      this.skyMat.uniforms.uTime.value = elapsed;
    }
    for (const bird of this.skyBirds) {
      const ang = elapsed * bird.speed + bird.phase;
      const nx = bird.baseX + Math.cos(ang) * bird.radiusX;
      const nz = bird.baseZ + Math.sin(ang) * bird.radiusZ;
      const ny = bird.baseY + Math.sin(ang * 2.0 + bird.phase) * 1.4;
      const dx = -Math.sin(ang) * bird.radiusX;
      const dz = Math.cos(ang) * bird.radiusZ;
      bird.group.position.set(nx, ny, nz);
      bird.group.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(elapsed * bird.flapSpeed + bird.phase) * 0.42;
      bird.leftWing.rotation.z = flap;
      bird.rightWing.rotation.z = -flap;
    }

    if (this.aiHornGlobalCooldown > 0) {
      this.aiHornGlobalCooldown = Math.max(0, this.aiHornGlobalCooldown - dt);
    }

    // 1. Flashing amber roadwork beacons
    const beaconFlash = Math.sin(elapsed * 7.5) > 0 ? 3.4 : 0.2;
    for (const m of this.beaconMats) {
      m.emissiveIntensity = beaconFlash;
    }

    // 2. Traffic lights state machine
    for (const tl of this.trafficLights) {
      const distAhead = this.carZ - tl.z;
      if (
        this.phase === 'driving' &&
        tl.triggerRedOnApproach &&
        !tl.triggeredApproach &&
        distAhead < 78 &&
        distAhead > 34
      ) {
        tl.triggeredApproach = true;
        if (tl.state === 'green') {
          tl.state = 'amber';
          tl.stateTimer = 0;
          tl.rig.setState('amber');
        }
      }

      tl.stateTimer += dt;
      if (tl.state === 'green' && tl.stateTimer >= tl.greenDuration) {
        tl.state = 'amber';
        tl.stateTimer = 0;
        tl.rig.setState('amber');
      } else if (tl.state === 'amber' && tl.stateTimer >= tl.amberDuration) {
        tl.state = 'red';
        tl.stateTimer = 0;
        tl.rig.setState('red');
      } else if (tl.state === 'red' && tl.stateTimer >= tl.redDuration) {
        tl.state = 'green';
        tl.stateTimer = 0;
        tl.rig.setState('green');
      }
    }

    // 3. Realistic Multi-Pedestrian Crosswalks:
    //    - Ped 0 begins crossing on approach; Ped 1 & 2 wait at the curbs until driver or AI traffic yields
    //    - Pedestrians NEVER walk blindly into moving cars, steer around stopped car bumpers, and
    //      enforce solid non-penetration against Player + ALL AI vehicles + Police cars every frame!
    //    - After reaching the opposite sidewalk, EVERY pedestrian turns smoothly onto the sidewalk and keeps walking!
    const playerKmh = Math.abs(this.speedMs) * 3.6;
    const roadHalfW = this.roadWidth / 2;

    const enforceSolidVehicleSeparationForPerson = (pos: THREE.Vector3): void => {
      // 1. Player car hull
      this.pushPersonOutsideVehicleHull(pos, this.carX, this.carZ, this.carYaw, 1.32, 2.62);
      // 2. Every nearby AI vehicle hull (sedans, SUVs, buses, trucks, motos, bikes)
      for (const ai of this.aiCars) {
        if (Math.abs(pos.z - ai.z) > 10 || Math.abs(pos.x - ai.x) > 10) continue;
        this.pushPersonOutsideVehicleHull(
          pos,
          ai.x,
          ai.z,
          ai.headingY,
          ai.rig.width * 0.5 + 0.44,
          ai.rig.length * 0.5 + 0.48
        );
      }
      // 3. Active police patrol cruiser
      if (this.policeSeq) {
        this.pushPersonOutsideVehicleHull(
          pos,
          this.policeSeq.cruiserPos.x,
          this.policeSeq.cruiserPos.z,
          this.policeSeq.cruiserYaw,
          1.34,
          2.68
        );
      }
    };

    const inspectVehicleBlockingStep = (
      candX: number,
      candZ: number
    ): { blockedMoving: boolean; stoppedAvoidZ: number | null } => {
      const checkVehicle = (
        vx: number,
        vz: number,
        vYaw: number,
        vSpeed: number,
        halfW: number,
        halfL: number
      ): { hit: boolean; moving: boolean; avoidZ: number } => {
        const dx = candX - vx;
        const dz = candZ - vz;
        if (Math.abs(dx) > halfL + 2.5 || Math.abs(dz) > halfL + 2.5) {
          return { hit: false, moving: false, avoidZ: candZ };
        }
        const sinY = Math.sin(vYaw);
        const cosY = Math.cos(vYaw);
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;
        if (Math.abs(lx) < halfW + 0.42 && Math.abs(lz) < halfL + 0.45) {
          // Guide pedestrian cleanly around nearest bumper (front or rear) of a stopped car
          const avoidSign = lz >= 0 ? 1 : -1;
          const avoidZ = vz + avoidSign * (halfL + 0.85);
          return { hit: true, moving: Math.abs(vSpeed) > 0.75, avoidZ };
        }
        return { hit: false, moving: false, avoidZ: candZ };
      };

      const pCheck = checkVehicle(this.carX, this.carZ, this.carYaw, this.speedMs, 1.24, 2.52);
      if (pCheck.hit) {
        return {
          blockedMoving: pCheck.moving,
          stoppedAvoidZ: pCheck.moving ? null : pCheck.avoidZ,
        };
      }

      for (const ai of this.aiCars) {
        if (Math.abs(candZ - ai.z) > 10 || Math.abs(candX - ai.x) > 10) continue;
        const aiCheck = checkVehicle(
          ai.x,
          ai.z,
          ai.headingY,
          ai.speedMs,
          ai.rig.width * 0.5 + 0.42,
          ai.rig.length * 0.5 + 0.46
        );
        if (aiCheck.hit) {
          return {
            blockedMoving: aiCheck.moving,
            stoppedAvoidZ: aiCheck.moving ? null : aiCheck.avoidZ,
          };
        }
      }

      return { blockedMoving: false, stoppedAvoidZ: null };
    };

    for (const cw of this.crosswalks) {
      const distAhead = this.carZ - cw.z;
      const driverYieldingNearBar =
        this.phase === 'driving' && distAhead < 28 && distAhead > 1.2 && playerKmh < 20;

      // Also check if an AI car is right on top of the curb lane moving fast before Ped steps off curb
      const curbLaneClearForStart = (startX: number, dir: 1 | -1): boolean => {
        const probeX = startX + dir * 2.2;
        for (const ai of this.aiCars) {
          if (Math.abs(ai.x - probeX) < ai.rig.width * 0.5 + 1.4 && Math.abs(ai.z - cw.z) < ai.rig.length * 0.5 + 4.5 && ai.speedMs > 2.2) {
            return false;
          }
        }
        return true;
      };

      let anyCrossingOnRoad = false;
      let anyStillWaiting = false;
      let allClearedRoad = true;

      for (const actor of cw.pedestrians) {
        if (actor.state === 'waiting') {
          anyStillWaiting = true;
          allClearedRoad = false;
          const shouldStart =
            this.phase === 'driving' &&
            curbLaneClearForStart(actor.x, actor.dir) &&
            ((!actor.waitsForYield && distAhead < cw.triggerDist && distAhead > 6) ||
              (actor.waitsForYield && driverYieldingNearBar));
          if (shouldStart) {
            actor.state = 'crossing';
            cw.pedestrianActive = true;
            cw.pedestrianWaiting = false;
          } else {
            _vecA.set(actor.x, 0, actor.z);
            enforceSolidVehicleSeparationForPerson(_vecA);
            actor.x = _vecA.x;
            actor.z = _vecA.z;
            // Subtle idle head/body readiness while waiting at curb watching oncoming traffic
            actor.rig.root.position.set(actor.x, 0.14, actor.z);
            actor.rig.root.rotation.y = actor.dir < 0 ? -Math.PI / 2 : Math.PI / 2;
            animateRealisticPerson(actor.rig, 0, 'idle');
          }
        } else if (actor.state === 'crossing') {
          allClearedRoad = false;
          const prevX = actor.x;
          const prevZ = actor.z;
          const stepX = actor.x + actor.dir * actor.speed * dt;
          const obstacle = inspectVehicleBlockingStep(stepX, actor.z);

          if (obstacle.blockedMoving) {
            // Pause safely outside moving vehicle path instead of stepping into a moving car!
            actor.z = THREE.MathUtils.damp(actor.z, actor.homeZ, 1.5, dt);
          } else if (obstacle.stoppedAvoidZ !== null) {
            // Smoothly detour around the nearest front/rear bumper of a stopped vehicle blocking the zebra stripes
            const detourDir = obstacle.stoppedAvoidZ >= actor.z ? 1 : -1;
            actor.z += detourDir * actor.speed * 0.92 * dt;
            // Once clear of the bumper in Z, resume X progress
            const detourCheck = inspectVehicleBlockingStep(stepX, actor.z);
            if (!detourCheck.blockedMoving && detourCheck.stoppedAvoidZ === null) {
              actor.x = stepX;
            }
          } else {
            // Clear path: walk steadily across the zebra crossing and return gently toward homeZ
            actor.x = stepX;
            actor.z = THREE.MathUtils.damp(actor.z, actor.homeZ, 2.2, dt);
          }

          // Mandatory hard solid hull separation against Player + ALL AI + Police vehicles (ZERO clipping!)
          _vecA.set(actor.x, 0, actor.z);
          enforceSolidVehicleSeparationForPerson(_vecA);
          actor.x = _vecA.x;
          actor.z = _vecA.z;

          const onRoadSurface = Math.abs(actor.x) < roadHalfW + 0.15;
          if (onRoadSurface) anyCrossingOnRoad = true;

          const movedDx = actor.x - prevX;
          const movedDz = actor.z - prevZ;
          const movedDist = Math.hypot(movedDx, movedDz);

          if (movedDist > 0.002) {
            actor.walkPhase += dt * (actor.speed * 4.8);
            animateRealisticPerson(actor.rig, actor.walkPhase, 'walk');
            const targetRotY = Math.atan2(movedDx, movedDz);
            actor.rig.root.rotation.y = lerpAngle(actor.rig.root.rotation.y, targetRotY, Math.min(1, dt * 10));
          } else {
            animateRealisticPerson(actor.rig, 0, 'idle');
            actor.rig.root.rotation.y = lerpAngle(
              actor.rig.root.rotation.y,
              actor.dir < 0 ? -Math.PI / 2 : Math.PI / 2,
              Math.min(1, dt * 8)
            );
          }

          const curbY = onRoadSurface ? 0 : 0.14;
          actor.rig.root.position.set(actor.x, curbY, actor.z);

          // Reached opposite sidewalk? Turn smoothly onto the sidewalk and CONTINUE walking toward destination!
          const reachedOpposite =
            (actor.dir < 0 && actor.x <= actor.targetSidewalkX) ||
            (actor.dir > 0 && actor.x >= actor.targetSidewalkX);
          if (reachedOpposite) {
            actor.x = actor.targetSidewalkX;
            actor.state = 'departing';
          }
        } else {
          // 'departing': Continue walking naturally along the opposite sidewalk toward destination!
          actor.z += actor.departDirZ * (actor.speed * 0.78) * dt;
          // Keep walking along a realistic 55m stretch of sidewalk before gently looping out of sight
          if (Math.abs(actor.z - actor.homeZ) > 55) {
            actor.departDirZ = actor.departDirZ === 1 ? -1 : 1;
          }
          _vecA.set(actor.x, 0, actor.z);
          enforceSolidVehicleSeparationForPerson(_vecA);
          actor.x = _vecA.x;
          actor.z = _vecA.z;

          actor.walkPhase += dt * (actor.speed * 4.2);
          actor.rig.root.position.set(actor.x, 0.14, actor.z);
          actor.rig.root.rotation.y = actor.departDirZ > 0 ? 0 : Math.PI;
          if (Math.abs(actor.z - this.carZ) < 110) {
            animateRealisticPerson(actor.rig, actor.walkPhase, 'walk');
          }
        }
      }

      // Sync summary fields on CrosswalkCheckpoint so AI priority & rule checks stay accurate
      const leadPed = cw.pedestrians[0];
      cw.pedestrianX = leadPed.x;
      cw.pedestrianActive = anyCrossingOnRoad;
      cw.pedestrianWaiting = !anyCrossingOnRoad && anyStillWaiting;
      cw.pedestrianCrossed = !anyCrossingOnRoad && (allClearedRoad || leadPed.state === 'departing');
    }

    // 3b. Strolling Sidewalk Pedestrians walking naturally along both curbs (also solid vs player car if driving on curb!)
    for (const sw of this.sidewalkWalkers) {
      sw.z += sw.dir * sw.speed * dt;
      if (sw.z <= sw.minZ) {
        sw.z = sw.minZ;
        sw.dir = 1;
      } else if (sw.z >= sw.maxZ) {
        sw.z = sw.maxZ;
        sw.dir = -1;
      }
      if (Math.abs(sw.z - this.carZ) < 10 && Math.abs(sw.x - this.carX) < 6) {
        _vecA.set(sw.x, 0, sw.z);
        this.pushPersonOutsideVehicleHull(_vecA, this.carX, this.carZ, this.carYaw, 1.32, 2.62);
        sw.x = _vecA.x;
        sw.z = _vecA.z;
      }
      sw.walkPhase += dt * (sw.speed * 5.4);
      sw.rig.root.position.set(sw.x, sw.baseY, sw.z);
      sw.rig.root.rotation.y = sw.dir > 0 ? 0 : Math.PI;
      // Only fully animate articulated limbs for walkers reasonably close to the player for 60fps efficiency
      if (Math.abs(sw.z - this.carZ) < 115) {
        animateRealisticPerson(sw.rig, sw.walkPhase, 'walk');
      }
    }

    // Helper: compute exact smooth arc X position & slope around roundabouts (ZERO sideways sliding!)
    const computeCorridorArcX = (z: number, baseLaneX: number, sideSign: 1 | -1) => {
      for (const rb of this.roundabouts) {
        const dz = z - rb.centerZ;
        const blendR = rb.outerRadius + 6.0;
        if (Math.abs(dz) < blendR) {
          const circR = rb.innerRadius + 4.3;
          const u = dz / blendR; // -1..1
          const blend = 0.5 * (1 + Math.cos(u * Math.PI));
          const amp = circR - Math.abs(baseLaneX);
          const x = baseLaneX + sideSign * blend * amp;
          const dxdz = -sideSign * amp * 0.5 * (Math.PI / blendR) * Math.sin(u * Math.PI);
          return { x, dxdz, inRb: true, rb };
        }
      }
      return { x: baseLaneX, dxdz: 0, inRb: false, rb: null as RoundaboutCheckpoint | null };
    };

    // Helper: tight, realistic forward obstacle detector so cars in adjacent/perpendicular lanes NEVER cause false deadlocks!
    const closestVehicleAhead = (ai: AiCarInstance, maxDist: number, ignorePlayerOutsideRadius?: { cx: number; cz: number; maxR: number }): number => {
      const fwdX = -Math.sin(ai.headingY);
      const fwdZ = -Math.cos(ai.headingY);
      let best = Infinity;

      const checkTarget = (tx: number, tz: number, targetLen: number, targetWidth: number) => {
        const rx = tx - ai.x;
        const rz = tz - ai.z;
        const fwd = rx * fwdX + rz * fwdZ;
        const bumperGap = fwd - (ai.rig.length * 0.5 + targetLen * 0.5);
        if (fwd <= 0.4 || bumperGap >= maxDist) return;
        const lat = Math.abs(rx * fwdZ - rz * fwdX);
        // Tight realistic lane corridor check so cars waiting behind perpendicular stop lines don't block crossing traffic
        const latThreshold = Math.max(1.52, (ai.rig.width + targetWidth) * 0.46);
        if (lat < latThreshold && bumperGap < best) {
          best = Math.max(0.1, bumperGap);
        }
      };

      if (this.phase === 'driving') {
        const skipPlayer =
          ignorePlayerOutsideRadius !== undefined &&
          Math.hypot(this.carX - ignorePlayerOutsideRadius.cx, this.carZ - ignorePlayerOutsideRadius.cz) >
            ignorePlayerOutsideRadius.maxR;
        if (!skipPlayer) {
          checkTarget(this.carX, this.carZ, 4.4, 1.9);
        }
      }
      for (const other of this.aiCars) {
        if (other === ai) continue;
        // Circulating roundabout cars should never freeze for cars stopped OUTSIDE the roundabout entry!
        if (
          ignorePlayerOutsideRadius !== undefined &&
          Math.hypot(other.x - ignorePlayerOutsideRadius.cx, other.z - ignorePlayerOutsideRadius.cz) >
            ignorePlayerOutsideRadius.maxR
        ) {
          continue;
        }
        checkTarget(other.x, other.z, other.rig.length, other.rig.width);
      }
      return best;
    };

    // Helper: law-compliant AI vehicle horn / bicycle bell (honks for imminent danger OR polite green-light reminder outside quiet zones)
    const tryAiHonk = (ai: AiCarInstance, style: 'polite' | 'urgent') => {
      if (this.phase !== 'driving') return;
      if ((ai.hornCooldown ?? 0) > 0 || this.aiHornGlobalCooldown > 0) return;
      const distToPlayer = Math.hypot(this.carX - ai.x, this.carZ - ai.z);
      if (distToPlayer > 44) return;

      const aiZone = this.getActiveZone(ai.z);
      const quietZone =
        Boolean(aiZone.noHornZone) ||
        (this.timeOfDay === 'dusk' && aiZone.isUrban && this.country.rules.hornForbiddenNightUrban);
      // Respect highway code: in quiet/school zones or dusk urban, ONLY honk on imminent danger!
      if (quietZone && style === 'polite') return;

      const audioType: 'car' | 'heavy' | 'motorcycle' | 'bicycle' =
        ai.variant === 'bicycle'
          ? 'bicycle'
          : ai.variant === 'motorcycle'
            ? 'motorcycle'
            : ai.variant === 'bus' || ai.variant === 'truck'
              ? 'heavy'
              : 'car';

      this.audio.playAiHorn(distToPlayer, audioType, style);
      ai.hornCooldown = style === 'urgent' ? 4.2 : 7.5;
      this.aiHornGlobalCooldown = style === 'urgent' ? 1.5 : 2.6;
      if (ai.variant !== 'bicycle') {
        ai.honkFlashTimer = 0.42;
      }
    };

    // 4. AI Traffic vehicles (law-abiding drivers: obey lights, STOP, crosswalks, speed limits, roundabouts,
    // right-hand priority, legal overtaking with blinkers, mandatory headlights & realistic horns!)
    for (const ai of this.aiCars) {
      if (ai.collisionCooldown > 0) ai.collisionCooldown -= dt;
      if ((ai.hornCooldown ?? 0) > 0) ai.hornCooldown = Math.max(0, (ai.hornCooldown ?? 0) - dt);
      if ((ai.honkFlashTimer ?? 0) > 0) ai.honkFlashTimer = Math.max(0, (ai.honkFlashTimer ?? 0) - dt);

      // POLICE ROADBLOCK ("Estrada Interrompida"): Officer 2 halts all surrounding traffic so no vehicle interferes!
      if (this.policeSeq) {
        const distToBlock = Math.hypot(ai.x - this.carX, ai.z - this.carZ);
        if (distToBlock < 48) {
          ai.speedMs = THREE.MathUtils.damp(ai.speedMs, 0, 9.5, dt);
          ai.rig.brakeLightMat.emissiveIntensity = 3.4;
          const hazardPulse = distToBlock < 28 && Math.floor(elapsed * 3.4) % 2 === 0;
          ai.rig.leftBlinkerMat.emissiveIntensity = hazardPulse ? 3.2 : 0;
          ai.rig.rightBlinkerMat.emissiveIntensity = hazardPulse ? 3.2 : 0;
          continue;
        }
      }

      let isBraking = false;
      let waitingAtRedOrPed = false;
      let desiredBlinker: 'none' | 'left' | 'right' | 'hazard' = 'none';
      const aiZone = this.getActiveZone(ai.z);

      if (ai.lane === 'same') {
        const homeLaneX = ai.laneOffsetX ?? RIGHT_LANE_X;
        let activeLaneOffset = ai.currentLaneOffset ?? homeLaneX;
        let targetSpeed = Math.min(ai.baseSpeedMs, (aiZone.limitKmh / 3.6) * 0.93);

        // Roadworks speed & smooth cone-avoidance with blinkers!
        let inRoadworksAvoid = false;
        for (const rw of this.roadworks) {
          if (ai.z <= rw.startZ + 22 && ai.z >= rw.endZ - 14) {
            targetSpeed = Math.min(targetSpeed, (this.country.speeds.roadworks / 3.6) * 0.92);
            if (ai.z <= rw.startZ + 12 && ai.z >= rw.endZ - 4) {
              inRoadworksAvoid = true;
              if (ai.z > rw.startZ - 6) desiredBlinker = 'left';
              else if (ai.z < rw.endZ + 12) desiredBlinker = 'right';
            }
          }
        }

        // Legal AI Overtaking state machine (fast cars/motos legally overtake slow cyclists/buses/trucks using blinkers!)
        const canOvertakeType =
          ai.variant === 'sedan' ||
          ai.variant === 'suv' ||
          ai.variant === 'hatchback' ||
          ai.variant === 'motorcycle';
        const nearProtectedZone =
          aiZone.noOvertake ||
          Boolean(aiZone.isSchoolZone) ||
          Boolean(aiZone.isRoadworks) ||
          this.roundabouts.some((rb) => Math.abs(ai.z - rb.centerZ) < rb.outerRadius + 55) ||
          this.crosswalks.some((cw) => Math.abs(ai.z - cw.z) < 42) ||
          this.stops.some((st) => Math.abs(ai.z - st.z) < 45) ||
          this.trafficLights.some((tl) => Math.abs(ai.z - tl.z) < 45) ||
          this.junctions.some((jn) => Math.abs(ai.z - jn.z) < 42);

        if (!ai.overtakeState) ai.overtakeState = 'none';

        if (canOvertakeType && ai.overtakeState === 'none' && !nearProtectedZone && !inRoadworksAvoid) {
          // Look for a noticeably slower vehicle directly ahead in same lane (e.g. bicycle, bus, truck)
          const slowAhead = this.aiCars.find(
            (o) =>
              o !== ai &&
              o.lane === 'same' &&
              ai.z - o.z > 5.5 &&
              ai.z - o.z < 18 &&
              Math.abs(o.x - activeLaneOffset) < 2.0 &&
              o.baseSpeedMs < ai.baseSpeedMs - 2.6
          );
          if (slowAhead) {
            // Check oncoming lane AND player clearance before initiating legal overtake!
            const oncomingBlocked = this.aiCars.some(
              (o) => o.lane === 'oncoming' && ai.z - o.z > -15 && ai.z - o.z < 95
            );
            const playerInLeftLane =
              this.phase === 'driving' &&
              this.carX < 0.8 &&
              Math.abs(this.carZ - ai.z) < 28;
            if (!oncomingBlocked && !playerInLeftLane) {
              ai.overtakeState = 'shifting_left';
              ai.overtakeTarget = slowAhead;
            }
          }
        }

        let desiredLaneX = inRoadworksAvoid ? Math.min(homeLaneX, RIGHT_LANE_X - 0.72) : homeLaneX;
        if (ai.overtakeState === 'shifting_left') {
          desiredBlinker = 'left';
          desiredLaneX = LEFT_LANE_X + 0.15;
          targetSpeed = Math.min(ai.baseSpeedMs * 1.12, (aiZone.limitKmh / 3.6) * 0.96);
          if (Math.abs(activeLaneOffset - desiredLaneX) < 0.25) {
            ai.overtakeState = 'passing';
          }
        } else if (ai.overtakeState === 'passing') {
          desiredLaneX = LEFT_LANE_X + 0.15;
          targetSpeed = Math.min(ai.baseSpeedMs * 1.12, (aiZone.limitKmh / 3.6) * 0.96);
          const t = ai.overtakeTarget;
          const oncomingClose = this.aiCars.some(
            (o) => o.lane === 'oncoming' && ai.z - o.z > 0 && ai.z - o.z < 40
          );
          if (!t || t.z - ai.z > (t.rig.length * 0.5 + ai.rig.length * 0.5 + 5.5) || nearProtectedZone || oncomingClose) {
            ai.overtakeState = 'shifting_right';
          }
        } else if (ai.overtakeState === 'shifting_right') {
          desiredBlinker = 'right';
          desiredLaneX = homeLaneX;
          if (Math.abs(activeLaneOffset - homeLaneX) < 0.18) {
            ai.overtakeState = 'none';
            ai.overtakeTarget = null;
          }
        }

        // Smooth lateral lane transition
        activeLaneOffset = THREE.MathUtils.damp(activeLaneOffset, desiredLaneX, 3.6, dt);
        ai.currentLaneOffset = activeLaneOffset;

        // Centralized Real-Time Traffic Priority Manager (semáforos, STOP, passadeiras, prioridade à direita, rotundas)
        const prio = this.evaluateAiTrafficPriority(ai, dt, targetSpeed);
        targetSpeed = Math.min(targetSpeed, prio.maxSpeedMs);
        if (prio.waitingAtSignalOrPed) waitingAtRedOrPed = true;
        if (prio.desiredBlinker !== 'none') desiredBlinker = prio.desiredBlinker;
        if (prio.urgentHornNeeded) tryAiHonk(ai, 'urgent');

        // Obey safe bumper-to-bumper distance to vehicles directly ahead in same lane
        const obstacleDist = closestVehicleAhead(ai, 14);
        if (obstacleDist < 3.4) {
          targetSpeed = 0;
        } else if (obstacleDist < 14) {
          targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.4) / 10.6));
        }

        // Realistic AI horn if player stops dead blocking open road / green light right in front of this AI car,
        // OR if player nearly sideswipes this vehicle/cyclist!
        if (this.phase === 'driving') {
          const dzToPlayer = ai.z - this.carZ;
          const dxToPlayer = Math.abs(this.carX - ai.x);
          const blockedByStoppedPlayer =
            dzToPlayer > 2.0 &&
            dzToPlayer < 11.5 &&
            dxToPlayer < 2.1 &&
            Math.abs(this.speedMs) < 0.4 &&
            !waitingAtRedOrPed &&
            !prio.mustYield;
          if (blockedByStoppedPlayer) {
            ai.playerBlockTimer = (ai.playerBlockTimer ?? 0) + dt;
            if (ai.playerBlockTimer > 3.6) {
              tryAiHonk(ai, 'polite');
              ai.playerBlockTimer = 0.8;
            }
          } else {
            ai.playerBlockTimer = 0;
          }
          // Cyclist rings bell / car honks urgently if player passes dangerously close (< 1.5m lateral)
          if (
            Math.abs(this.carZ - ai.z) < 4.5 &&
            dxToPlayer < (ai.rig.width * 0.5 + 1.15) &&
            Math.abs(this.speedMs) > 4.5 &&
            ai.variant === 'bicycle'
          ) {
            tryAiHonk(ai, 'urgent');
          }
        }

        const arcInfo = computeCorridorArcX(ai.z, activeLaneOffset, 1);
        if (arcInfo.inRb) {
          targetSpeed = Math.min(targetSpeed, 6.8);
        }

        const distToPlayer = this.carZ - ai.z;
        if (distToPlayer > 185) targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * 0.35);

        // Anti-deadlock recovery: if stuck > 3.2s (or 6.5s if yielding) NOT at a red light/pedestrian and no bumper directly blocking
        if (targetSpeed < 0.25 && !waitingAtRedOrPed && obstacleDist > 2.4) {
          ai.stuckTimer = (ai.stuckTimer ?? 0) + dt;
          const deadlockLimit = prio.mustYield ? 6.5 : 3.2;
          if (ai.stuckTimer > deadlockLimit) {
            targetSpeed = 4.6;
          }
        } else {
          ai.stuckTimer = 0;
        }

        isBraking = targetSpeed < ai.speedMs - 0.5 || targetSpeed < 0.2;
        const brakeRateSame = waitingAtRedOrPed && targetSpeed < 0.1 ? 13.0 : isBraking ? 8.2 : 4.5;
        ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, brakeRateSame, dt);
        if (targetSpeed < 0.05 && ai.speedMs < 0.14) ai.speedMs = 0;

        const prevX = ai.x;
        const prevZ = ai.z;
        const dsFactor = Math.hypot(arcInfo.dxdz, 1);
        ai.z -= (ai.speedMs * dt) / dsFactor;
        const nextArc = computeCorridorArcX(ai.z, activeLaneOffset, 1);
        ai.x = nextArc.x;

        const stepDx = ai.x - prevX;
        const stepDz = ai.z - prevZ;
        if (Math.hypot(stepDx, stepDz) > 0.0004) {
          const exactHeading = Math.atan2(-stepDx, -stepDz);
          ai.headingY = lerpAngle(ai.headingY, exactHeading, Math.min(1, dt * 14));
        }
        ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'oncoming') {
        const laneBaseX = ai.laneOffsetX ?? LEFT_LANE_X;
        let targetSpeed = Math.min(ai.baseSpeedMs, (aiZone.limitKmh / 3.6) * 0.92);

        // Centralized Real-Time Traffic Priority Manager (semáforos, STOP, passadeiras, entroncamentos, rotundas)
        const prio = this.evaluateAiTrafficPriority(ai, dt, targetSpeed);
        targetSpeed = Math.min(targetSpeed, prio.maxSpeedMs);
        if (prio.waitingAtSignalOrPed) waitingAtRedOrPed = true;
        if (prio.desiredBlinker !== 'none') desiredBlinker = prio.desiredBlinker;
        if (prio.urgentHornNeeded) tryAiHonk(ai, 'urgent');

        // Urgent horn + headlight flash if player is driving head-on in the oncoming lane!
        if (
          this.phase === 'driving' &&
          this.carX < -0.45 &&
          this.carZ - ai.z > 5 &&
          this.carZ - ai.z < 36 &&
          Math.abs(this.carX - ai.x) < 2.4 &&
          this.speedMs > 2.5
        ) {
          tryAiHonk(ai, 'urgent');
        }

        const obstacleDist = closestVehicleAhead(ai, 14);
        if (obstacleDist < 3.4) {
          targetSpeed = 0;
        } else if (obstacleDist < 14) {
          targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.4) / 10.6));
        }

        const arcInfo = computeCorridorArcX(ai.z, laneBaseX, -1);
        if (arcInfo.inRb) {
          targetSpeed = Math.min(targetSpeed, 6.8);
        }

        if (targetSpeed < 0.25 && !waitingAtRedOrPed && !prio.mustYield && obstacleDist > 2.4) {
          ai.stuckTimer = (ai.stuckTimer ?? 0) + dt;
          if (ai.stuckTimer > 3.2) {
            targetSpeed = 4.6;
          }
        } else {
          ai.stuckTimer = 0;
        }

        isBraking = targetSpeed < ai.speedMs - 0.5 || targetSpeed < 0.2;
        const brakeRateOnc = waitingAtRedOrPed && targetSpeed < 0.1 ? 13.0 : isBraking ? 8.2 : 4.5;
        ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, brakeRateOnc, dt);
        if (targetSpeed < 0.05 && ai.speedMs < 0.14) ai.speedMs = 0;

        const prevX = ai.x;
        const prevZ = ai.z;
        const dsFactor = Math.hypot(arcInfo.dxdz, 1);
        ai.z += (ai.speedMs * dt) / dsFactor;

        if (ai.z > this.carZ + 95) {
          ai.z = this.carZ - 320 - Math.random() * 140;
          ai.clearedStopId = undefined;
          ai.stopPauseTimer = 0;
          const respawnArc = computeCorridorArcX(ai.z, laneBaseX, -1);
          ai.x = respawnArc.x;
          ai.headingY = Math.PI;
        } else {
          const nextArc = computeCorridorArcX(ai.z, laneBaseX, -1);
          ai.x = nextArc.x;
          const stepDx = ai.x - prevX;
          const stepDz = ai.z - prevZ;
          if (Math.hypot(stepDx, stepDz) > 0.0004) {
            const exactHeading = Math.atan2(-stepDx, -stepDz);
            ai.headingY = lerpAngle(ai.headingY, exactHeading, Math.min(1, dt * 14));
          }
        }
        ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'cross') {
        const dir = ai.crossDir ?? 1;
        let targetSpeed = ai.baseSpeedMs;

        // Centralized Real-Time Traffic Priority Manager (perpendicular traffic light phase + box clearance)
        const prio = this.evaluateAiTrafficPriority(ai, dt, targetSpeed);
        targetSpeed = Math.min(targetSpeed, prio.maxSpeedMs);
        if (prio.waitingAtSignalOrPed) waitingAtRedOrPed = true;
        if (prio.urgentHornNeeded) tryAiHonk(ai, 'urgent');

        const obstacleDist = closestVehicleAhead(ai, 12);
        if (obstacleDist < 3.6) {
          targetSpeed = 0;
          if (Math.hypot(this.carX - ai.x, this.carZ - ai.z) < 11 && ai.speedMs > 2.2) {
            tryAiHonk(ai, 'urgent');
          }
        } else if (obstacleDist < 12) {
          targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.6) / 8.4));
        }

        if (targetSpeed < 0.25 && !waitingAtRedOrPed && !prio.mustYield && obstacleDist > 2.4) {
          ai.stuckTimer = (ai.stuckTimer ?? 0) + dt;
          if (ai.stuckTimer > 3.0) {
            targetSpeed = 4.8;
          }
        } else {
          ai.stuckTimer = 0;
        }

        isBraking = targetSpeed < ai.speedMs - 0.5 || targetSpeed < 0.2;
        ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, isBraking ? 8.0 : 4.8, dt);
        ai.x += dir * ai.speedMs * dt;
        // Keep crossing vehicles strictly inside actual Ring Boulevard asphalt bounds (±(SIDE_AVE_X - 3))
        // and reverse smoothly at the far Ring intersection instead of entering buildings or vanishing in view!
        const crossLimitX = SIDE_AVE_X - 3.2;
        if (dir > 0 && ai.x >= crossLimitX) {
          ai.x = crossLimitX;
          ai.crossDir = -1;
          ai.z = (ai.crossCenterZ ?? ai.z) - 2.3;
          ai.headingY = Math.PI / 2;
        } else if (dir < 0 && ai.x <= -crossLimitX) {
          ai.x = -crossLimitX;
          ai.crossDir = 1;
          ai.z = (ai.crossCenterZ ?? ai.z) + 2.3;
          ai.headingY = -Math.PI / 2;
        }
        ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'roundabout' && ai.rbCenterZ !== undefined && ai.rbRadius !== undefined) {
        // Counter-clockwise circulation inside roundabout — real-time priority via Traffic Priority Manager
        const cz = ai.rbCenterZ;
        const curAngle = ai.rbAngle ?? 0;
        const prio = this.evaluateAiTrafficPriority(ai, dt, ai.baseSpeedMs);
        let targetSpeed = prio.maxSpeedMs;
        if (prio.desiredBlinker !== 'none') desiredBlinker = prio.desiredBlinker;
        if (prio.urgentHornNeeded) tryAiHonk(ai, 'urgent');

        const obstacleDist = closestVehicleAhead(ai, 10, { cx: 0, cz, maxR: ai.rbRadius + 2.5 });
        if (obstacleDist < 3.8) {
          targetSpeed = 0;
        } else if (obstacleDist < 10) {
          targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.8) / 6.2));
        }

        isBraking = targetSpeed < ai.speedMs - 0.4 || targetSpeed < 0.2;
        ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, isBraking ? 8.5 : 5.0, dt);

        const nextAngle = (curAngle + (ai.speedMs / ai.rbRadius) * dt) % (Math.PI * 2);
        ai.rbAngle = nextAngle;
        ai.x = Math.sin(nextAngle) * ai.rbRadius;
        ai.z = cz + Math.cos(nextAngle) * ai.rbRadius;
        ai.headingY = Math.atan2(-Math.cos(nextAngle), Math.sin(nextAngle));
        ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
        ai.rig.root.position.set(ai.x, 0, ai.z);
        ai.rig.root.rotation.y = ai.headingY;
      } else if (ai.lane === 'junction_right' && ai.junctionId) {
        const jn = this.junctions.find((j) => j.id === ai.junctionId);
        if (jn && this.phase === 'driving') {
          const distAhead = this.carZ - jn.z;
          if (!ai.junctionActive && distAhead < 74 && distAhead > 10) {
            ai.junctionActive = true;
            jn.approachingCarTriggered = true;
          }
          if (ai.junctionActive) {
            const prio = this.evaluateAiTrafficPriority(ai, dt, ai.baseSpeedMs);
            let targetSpeed = prio.maxSpeedMs;
            if (prio.desiredBlinker !== 'none') desiredBlinker = prio.desiredBlinker;
            if (prio.urgentHornNeeded) tryAiHonk(ai, 'urgent');

            const obstacleDist = closestVehicleAhead(ai, 12);
            if (obstacleDist < 3.6) {
              targetSpeed = 0;
            } else if (obstacleDist < 12) {
              targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.6) / 8.4));
            }

            isBraking = targetSpeed < ai.speedMs - 0.5 || targetSpeed < 0.2;
            ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, isBraking ? 8.5 : 5.2, dt);

            const targetSouthLaneX = this.leftLaneX;
            if (jn.kind === 't_right') {
              // T-junction from right: cross into main road then curve smoothly LEFT onto southbound lane — NEVER drives into left buildings!
              if (ai.x > targetSouthLaneX + 0.35 && Math.abs(ai.z - (jn.z - 2.3)) < 3.2) {
                ai.x -= ai.speedMs * dt;
                if (ai.x < 1.8) {
                  const turnBlend = THREE.MathUtils.clamp((1.8 - ai.x) / (1.8 - targetSouthLaneX), 0, 1);
                  ai.z = THREE.MathUtils.lerp(jn.z - 2.3, jn.z + 2.2, turnBlend * turnBlend);
                  ai.headingY = lerpAngle(ai.headingY, Math.PI / 2 + turnBlend * (Math.PI / 2), Math.min(1, dt * 10));
                } else {
                  ai.headingY = Math.PI / 2;
                }
              } else {
                // Now travelling smoothly south down the main avenue oncoming lane
                ai.x = THREE.MathUtils.damp(ai.x, targetSouthLaneX, 6.0, dt);
                ai.z += ai.speedMs * dt;
                ai.headingY = lerpAngle(ai.headingY, Math.PI, Math.min(1, dt * 10));
                if (ai.z > jn.z + 135 && Math.abs(ai.z - this.carZ) > 90) {
                  ai.x = 34;
                  ai.z = jn.z - 2.3;
                  ai.headingY = Math.PI / 2;
                }
              }
            } else {
              // 4-way crossroad_yield: asphalt continues all the way between East & West Ring Boulevards
              ai.x -= ai.speedMs * dt;
              ai.headingY = Math.PI / 2;
              if (ai.x < -(SIDE_AVE_X - 4.0)) {
                ai.x = SIDE_AVE_X - 4.0;
              }
            }
            ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
            ai.rig.root.position.set(ai.x, 0, ai.z);
            ai.rig.root.rotation.y = ai.headingY;
          }
        }
      } else if (ai.lane === 'junction_left' && ai.junctionId) {
        const jn = this.junctions.find((j) => j.id === ai.junctionId);
        if (jn) {
          const prio = this.evaluateAiTrafficPriority(ai, dt, 7.6);
          let targetSpeed = prio.maxSpeedMs;
          if (prio.desiredBlinker !== 'none') desiredBlinker = prio.desiredBlinker;

          const obstacleDist = closestVehicleAhead(ai, 11);
          if (obstacleDist < 3.6) {
            targetSpeed = 0;
          } else if (obstacleDist < 11) {
            targetSpeed = Math.min(targetSpeed, 7.6 * ((obstacleDist - 3.6) / 7.4));
          }

          const playerNear = Math.abs(this.carZ - jn.z) < 95;
          if (!playerNear && ai.x <= -(this.roadWidth / 2 + 1.2)) {
            targetSpeed = 0;
          }

          isBraking = targetSpeed < ai.speedMs - 0.4 || targetSpeed < 0.25;
          ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, isBraking ? 8.5 : 4.6, dt);

          const targetSouthLaneX = this.leftLaneX;
          if (ai.speedMs > 0.05) {
            if (ai.x < targetSouthLaneX - 0.35 && ai.z < jn.z + 5.5) {
              ai.x += ai.speedMs * dt;
              if (ai.x > targetSouthLaneX - 3.2) {
                const turnBlend = THREE.MathUtils.clamp(
                  (ai.x - (targetSouthLaneX - 3.2)) / 3.2,
                  0,
                  1
                );
                ai.z = THREE.MathUtils.lerp(jn.z + 2.3, jn.z + 5.2, turnBlend * turnBlend);
                ai.headingY = lerpAngle(ai.headingY, -Math.PI / 2 - turnBlend * (Math.PI / 2), Math.min(1, dt * 10));
              } else {
                ai.headingY = -Math.PI / 2;
              }
            } else {
              ai.x = THREE.MathUtils.damp(ai.x, targetSouthLaneX, 6.0, dt);
              ai.z += ai.speedMs * dt;
              ai.headingY = lerpAngle(ai.headingY, Math.PI, Math.min(1, dt * 10));
              if (ai.z > jn.z + 135 && Math.abs(ai.z - this.carZ) > 90) {
                ai.x = ai.initialX;
                ai.z = ai.initialZ;
                ai.headingY = -Math.PI / 2;
                ai.speedMs = 0;
              }
            }
          }
          ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 2.8 : 0.4;
          ai.rig.root.position.set(ai.x, 0, ai.z);
          ai.rig.root.rotation.y = ai.headingY;
        }
      } else if (ai.lane === 'ring_north' || ai.lane === 'ring_south') {
        let targetSpeed = Math.min(ai.baseSpeedMs, (this.country.speeds.urbanDL / 3.6) * 0.94);

        // Centralized Real-Time Traffic Priority Manager (side STOP signs & side-road right-hand priority)
        const prio = this.evaluateAiTrafficPriority(ai, dt, targetSpeed);
        targetSpeed = Math.min(targetSpeed, prio.maxSpeedMs);
        if (prio.waitingAtSignalOrPed) waitingAtRedOrPed = true;

        const obstacleDist = closestVehicleAhead(ai, 14);
        if (obstacleDist < 3.6) {
          targetSpeed = 0;
        } else if (obstacleDist < 14) {
          targetSpeed = Math.min(targetSpeed, ai.baseSpeedMs * ((obstacleDist - 3.6) / 10.4));
        }

        // Politely honk if player stops blocking the ring avenue lane
        if (this.phase === 'driving') {
          const sameSide = Math.abs(this.carX - ai.x) < 2.2;
          const aheadDist = ai.lane === 'ring_north' ? ai.z - this.carZ : this.carZ - ai.z;
          if (sameSide && aheadDist > 2.5 && aheadDist < 11 && Math.abs(this.speedMs) < 0.4 && !prio.mustYield) {
            ai.playerBlockTimer = (ai.playerBlockTimer ?? 0) + dt;
            if (ai.playerBlockTimer > 3.6) {
              tryAiHonk(ai, 'polite');
              ai.playerBlockTimer = 0.8;
            }
          } else {
            ai.playerBlockTimer = 0;
          }
        }

        isBraking = targetSpeed < ai.speedMs - 0.5 || targetSpeed < 0.2;
        ai.speedMs = THREE.MathUtils.damp(ai.speedMs, targetSpeed, isBraking ? 7.5 : 4.5, dt);

        if (ai.lane === 'ring_north') {
          ai.z -= ai.speedMs * dt;
          if (ai.z < -this.route.lengthM - 35) {
            ai.z = 12;
            ai.clearedStopId = undefined;
          }
        } else {
          ai.z += ai.speedMs * dt;
          if (ai.z > 14) {
            ai.z = -this.route.lengthM - 30;
            ai.clearedStopId = undefined;
          }
        }
        ai.rig.brakeLightMat.emissiveIntensity = isBraking ? 3.2 : 0.4;
        ai.rig.root.position.set(ai.x, 0, ai.z);
      }

      // Activate emergency hazard lights (4 piscas) if forced into an abrupt blockage or after a collision
      if (ai.collisionCooldown > 0.2 || ((ai.playerBlockTimer ?? 0) > 2.2 && ai.speedMs < 0.6)) {
        desiredBlinker = 'hazard';
      }

      // Apply realistic blinking turn signals (piscas) on every AI vehicle with independent relay phase!
      ai.blinker = desiredBlinker;
      const pulseOn = ((elapsed + (ai.blinkerPhaseOffset ?? 0)) % 0.84) < 0.42;
      const blinkGlow = pulseOn ? 3.8 : 0.0;
      ai.rig.leftBlinkerMat.emissiveIntensity =
        desiredBlinker === 'left' || desiredBlinker === 'hazard' ? blinkGlow : 0;
      ai.rig.rightBlinkerMat.emissiveIntensity =
        desiredBlinker === 'right' || desiredBlinker === 'hazard' ? blinkGlow : 0;

      // Law-compliant AI headlights: automatically ON at dusk, in Mandatory Lights zones, or during warning flash!
      const mustUseLights =
        this.timeOfDay === 'dusk' || Boolean(aiZone.mandatoryLightsZone) || ai.variant === 'motorcycle';
      const flashBoost = (ai.honkFlashTimer ?? 0) > 0 && Math.floor(elapsed * 16) % 2 === 0 ? 4.2 : 0;
      ai.rig.headlightMat.emissiveIntensity = Math.max(
        flashBoost,
        mustUseLights ? 2.45 : 0.65
      );

      const spinDelta = (ai.speedMs / 0.33) * dt;
      for (const w of ai.rig.wheelSpinMeshes) {
        w.rotation.x -= spinDelta;
      }
    }

    // Solid AI-to-AI separation pass so traffic cars never clip or merge into each other!
    this.resolveAiToAiOverlaps();
  }

  /**
   * Pushes a walking human (police officer or pedestrian) smoothly around a solid vehicle's
   * oriented bounding hull so nobody ever walks straight through the middle of a car!
   */
  private pushPersonOutsideVehicleHull(
    pos: THREE.Vector3,
    vehX: number,
    vehZ: number,
    vehYaw: number,
    halfW: number,
    halfL: number
  ): void {
    const dx = pos.x - vehX;
    const dz = pos.z - vehZ;
    const sinY = Math.sin(vehYaw);
    const cosY = Math.cos(vehYaw);
    // Transform world offset into vehicle-local coordinates (+X right, +Z rear)
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    if (Math.abs(lx) < halfW && Math.abs(lz) < halfL) {
      const pushX = halfW - Math.abs(lx);
      const pushZ = halfL - Math.abs(lz);
      let newLx = lx;
      let newLz = lz;
      if (pushX < pushZ) {
        newLx = (lx >= 0 ? 1 : -1) * halfW;
      } else {
        newLz = (lz >= 0 ? 1 : -1) * halfL;
      }
      pos.x = vehX + newLx * cosY + newLz * sinY;
      pos.z = vehZ - newLx * sinY + newLz * cosY;
    }
  }

  /**
   * Real physical vehicle-vs-AI solid collision resolution called EVERY physics frame!
   * Guarantees cars NEVER pass through each other, independent of infraction cooldowns.
   */
  private resolvePhysicalVehicleCollisions(): void {
    const pHalfW = 0.96;
    const pHalfL = 2.24;
    const pSin = Math.sin(this.carYaw);
    const pCos = Math.cos(this.carYaw);

    for (const ai of this.aiCars) {
      const dx = this.carX - ai.x;
      const dz = this.carZ - ai.z;
      const maxReach = 2.5 + ai.rig.length * 0.6;
      if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) continue;

      // Project into AI vehicle's oriented frame for accurate bumper & flank separation
      const aSin = Math.sin(ai.headingY);
      const aCos = Math.cos(ai.headingY);
      const relX = dx * aCos - dz * aSin;
      const relZ = dx * aSin + dz * aCos;

      // Approximate player's projected half-extents in AI frame
      const relYaw = this.carYaw - ai.headingY;
      const cRel = Math.abs(Math.cos(relYaw));
      const sRel = Math.abs(Math.sin(relYaw));
      const projPW = pHalfW * cRel + pHalfL * sRel;
      const projPL = pHalfW * sRel + pHalfL * cRel;

      const sumHalfW = ai.rig.width * 0.5 + projPW * 0.92;
      const sumHalfL = ai.rig.length * 0.5 + projPL * 0.92;

      const penX = sumHalfW - Math.abs(relX);
      const penZ = sumHalfL - Math.abs(relZ);
      if (penX > 0 && penZ > 0) {
        // Resolve overlap along minimum penetration axis!
        let sepLocalX = 0;
        let sepLocalZ = 0;
        if (penX < penZ) {
          sepLocalX = (relX >= 0 ? 1 : -1) * (penX + 0.04);
        } else {
          sepLocalZ = (relZ >= 0 ? 1 : -1) * (penZ + 0.04);
        }
        const sepWorldX = sepLocalX * aCos + sepLocalZ * aSin;
        const sepWorldZ = -sepLocalX * aSin + sepLocalZ * aCos;

        // Push player out cleanly (80%) and slightly nudge AI (20%) for solid impact feel
        this.carX += sepWorldX * 0.85;
        this.carZ += sepWorldZ * 0.85;
        if (ai.lane !== 'roundabout') {
          ai.x -= sepWorldX * 0.15;
          ai.z -= sepWorldZ * 0.15;
          ai.rig.root.position.set(ai.x, 0, ai.z);
        }

        // Capture velocities BEFORE impact resolution so we can determine accurately WHO hit WHOM!
        const prePlayerSpeed = this.speedMs;
        const preAiSpeed = ai.speedMs;

        // Kill closing velocity along impact normal so the car physically stops on impact!
        const sepLen = Math.hypot(sepWorldX, sepWorldZ);
        let playerClosingIntoAi = 0;
        let aiClosingIntoPlayer = 0;
        if (sepLen > 0.0001) {
          const nx = sepWorldX / sepLen;
          const nz = sepWorldZ / sepLen;
          const pVx = -pSin * prePlayerSpeed;
          const pVz = -pCos * prePlayerSpeed;
          const aVx = -aSin * preAiSpeed;
          const aVz = -aCos * preAiSpeed;
          // Normal (nx, nz) points from AI -> Player:
          // player moving toward AI has negative dot with normal; AI moving toward player has positive dot with normal.
          playerClosingIntoAi = -(pVx * nx + pVz * nz);
          aiClosingIntoPlayer = aVx * nx + aVz * nz;
          if (playerClosingIntoAi > 0) {
            this.speedMs = -Math.sign(this.speedMs) * Math.min(Math.abs(this.speedMs) * 0.18, 1.2);
          }
        }
        ai.speedMs = Math.min(ai.speedMs, 0.2);

        // Log rule event & crash SFX only when cooldown allows (throttled cleanly)
        if (this.phase === 'driving' && !this.policeSeq && ai.collisionCooldown <= 0) {
          ai.collisionCooldown = 3.5;
          this.audio.playCollisionSound();

          // Check player-local longitudinal offset of AI car (+Z = rear bumper, -Z = front bumper)
          const pLocalZ = (-dx) * pSin + (-dz) * pCos;
          const playerWrongWay =
            Math.abs(this.carX) <= this.roadWidth / 2 &&
            this.carX < -0.55 &&
            Math.cos(this.carYaw) > 0.3;

          const aiHitStoppedPlayer =
            Math.abs(prePlayerSpeed) < 1.15 && aiClosingIntoPlayer > 0.35 && !playerWrongWay;
          const aiRearEndedPlayer =
            pLocalZ > 1.15 &&
            prePlayerSpeed >= -0.35 &&
            aiClosingIntoPlayer > Math.max(0.4, playerClosingIntoAi) &&
            !playerWrongWay;
          const aiDroveIntoLawfulPlayer =
            !playerWrongWay &&
            aiClosingIntoPlayer > playerClosingIntoAi + 1.55 &&
            playerClosingIntoAi < 1.15;

          const otherVehicleAtFault =
            aiHitStoppedPlayer || aiRearEndedPlayer || aiDroveIntoLawfulPlayer;

          if (otherVehicleAtFault) {
            // Other vehicle caused the collision: player is NOT blamed, loses 0 points, and is NEVER fined!
            this.recordRuleEvent(
              'Segurança',
              'Colisão sem culpa do condutor',
              'Outro veículo embateu no teu carro — sem culpa, sem perda de pontos e sem multa.',
              'compliant',
              0
            );
          } else {
            this.graveCollisions++;
            this.recordRuleEvent(
              'Segurança',
              'Colisão com outro veículo',
              'Não manteve distância de segurança ou invadiu a trajetória prioritária de outro veículo.',
              'very_grave',
              -this.country.rules.penalties.veryGrave
            );
          }
        }
      }
    }
  }

  private resolveAiToAiOverlaps(): void {
    const count = this.aiCars.length;
    for (let i = 0; i < count; i++) {
      const a = this.aiCars[i];
      for (let j = i + 1; j < count; j++) {
        const b = this.aiCars[j];
        const dx = a.x - b.x;
        const dz = a.z - b.z;
        const minDist = (a.rig.width + b.rig.width) * 0.52;
        if (Math.abs(dx) > 6.5 || Math.abs(dz) > 6.5) continue;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          if (a.lane !== 'roundabout') {
            a.x += nx * push;
            a.z += nz * push;
            a.rig.root.position.set(a.x, 0, a.z);
          }
          if (b.lane !== 'roundabout') {
            b.x -= nx * push;
            b.z -= nz * push;
            b.rig.root.position.set(b.x, 0, b.z);
          }
          a.speedMs *= 0.85;
          b.speedMs *= 0.85;
        }
      }
    }
  }

  private evaluateTrafficRules(dt: number): void {
    const kmh = Math.abs(this.speedMs) * 3.6;
    const zone = this.getActiveZone(this.carZ);
    const activeRb = this.getActiveRoundabout(this.carX, this.carZ, 4);
    const onMainCorridor = Math.abs(this.carX) <= this.roadWidth / 2 + 2.5;
    const effectiveLimitKmh = onMainCorridor || activeRb ? zone.limitKmh : this.country.speeds.urbanDL;
    const rules = this.country.rules;
    const pen = rules.penalties;
    const signs = this.country.signs;

    if (zone.limitKmh !== this.lastSpeedLimit) {
      if (zone.limitKmh < this.lastSpeedLimit) {
        this.speedGraceTimer = 2.6;
      }
      if (
        this.lastSpeedLimit === this.country.speeds.schoolZone &&
        !this.schoolZoneRewarded &&
        !this.schoolZoneViolated &&
        this.carZ < -940
      ) {
        this.schoolZoneRewarded = true;
        this.recordRuleEvent(
          signs.SCHOOL_ZONE.code,
          'Zona Escolar respeitada',
          `Manteve a velocidade segura de ${this.country.speeds.schoolZone} km/h durante toda a zona escolar.`,
          'compliant',
          2,
          'SCHOOL_ZONE'
        );
      }
      this.lastSpeedLimit = zone.limitKmh;
    }

    if (this.speedGraceTimer > 0) this.speedGraceTimer -= dt;
    if (this.speedingCooldown > 0) this.speedingCooldown -= dt;
    if (this.wrongWayCooldown > 0) this.wrongWayCooldown -= dt;
    if (this.solidLineCooldown > 0) this.solidLineCooldown -= dt;
    if (this.shoulderCooldown > 0) this.shoulderCooldown -= dt;
    if (this.tailgateCooldown > 0) this.tailgateCooldown -= dt;
    if (this.noLightsCooldown > 0) this.noLightsCooldown -= dt;
    if (this.highBeamDazzleCooldown > 0) this.highBeamDazzleCooldown -= dt;
    if (this.hornCooldown > 0) this.hornCooldown -= dt;
    if (this.turnEvalCooldown > 0) this.turnEvalCooldown -= dt;
    if (this.ringWrongWayCooldown > 0) this.ringWrongWayCooldown -= dt;
    if (this.cyclistClearanceCooldown > 0) this.cyclistClearanceCooldown -= dt;

    // 1. Speed limit evaluation (B13 / C13 / R-19) with fair real-world radar tolerance (+7 km/h, 2.2s sustained)
    if (!this.isCarOffRoad && kmh > effectiveLimitKmh + 7 && this.speedGraceTimer <= 0 && !activeRb) {
      this.speedingTimer += dt;
      if (onMainCorridor && zone.isSchoolZone) this.schoolZoneViolated = true;
      if (this.speedingTimer >= 2.2 && this.speedingCooldown <= 0) {
        this.speedingTimer = 0;
        this.speedingCooldown = 8.5;
        const speedSign = speedToSignType(effectiveLimitKmh);
        const severeExcess = kmh > effectiveLimitKmh + 25;
        const speedZoneLabel = onMainCorridor ? zone.zoneName : 'Avenida Lateral Urbana';
        this.recordRuleEvent(
          signs[speedSign].code,
          `Excesso de velocidade (${Math.round(kmh)} km/h)`,
          `Circulou acima do limite de ${effectiveLimitKmh} km/h em ${speedZoneLabel}.`,
          severeExcess ? 'grave' : 'medium',
          severeExcess ? -pen.grave : -pen.medium,
          speedSign
        );
      }
    } else {
      this.speedingTimer = Math.max(0, this.speedingTimer - dt * 2.5);
    }

    // 1b. Vehicle Lighting Rules (CV Manual pp. 29-31 & 45: Médios obrigatórios & Máximos encadeamento!)
    const lightsRequiredNow =
      Boolean(zone.mandatoryLightsZone) ||
      (this.timeOfDay === 'dusk' && rules.dippedBeamsRequiredAtDusk);

    if (zone.mandatoryLightsZone && this.headlightMode === 'dipped' && !this.mandatoryLightsRewarded && kmh > 10) {
      this.mandatoryLightsRewarded = true;
      this.recordRuleEvent(
        signs.MANDATORY_LIGHTS.code,
        'Luzes de cruzamento (médios) ligadas',
        'Ativou corretamente os médios (tecla L) na zona obrigatória sem provocar encadeamento.',
        'compliant',
        2,
        'MANDATORY_LIGHTS'
      );
    }

    if (lightsRequiredNow && this.headlightMode === 'off' && kmh > 14) {
      this.noLightsTimer += dt;
      if (this.noLightsTimer >= 3.2 && this.noLightsCooldown <= 0) {
        this.noLightsTimer = 0;
        this.noLightsCooldown = 11.0;
        this.recordRuleEvent(
          signs.MANDATORY_LIGHTS.code,
          'Circulação sem luzes de cruzamento (médios)',
          zone.mandatoryLightsZone
            ? 'O sinal de obrigação de luzes exige médios (tecla L) acesos neste troço.'
            : 'Desde o anoitecer ao amanhecer é obrigatório circular com os médios (tecla L) acesos.',
          'grave',
          -pen.grave,
          'MANDATORY_LIGHTS'
        );
      }
    } else {
      this.noLightsTimer = Math.max(0, this.noLightsTimer - dt * 2);
    }

    // High-beam dazzle check (Manual CV p. 29 & p. 45 -> Contraordenação MUITO GRAVE!)
    if (
      this.headlightMode === 'high' &&
      rules.highBeamsDazzleIsVeryGrave &&
      this.highBeamDazzleCooldown <= 0 &&
      kmh > 8
    ) {
      const dazzlingOncoming = this.aiCars.some(
        (ai) =>
          (ai.lane === 'oncoming' && this.carZ > ai.z && this.carZ - ai.z < 68) ||
          (ai.lane === 'same' && this.carZ > ai.z && this.carZ - ai.z < 35)
      );
      if (dazzlingOncoming) {
        this.highBeamDazzleCooldown = 10.0;
        this.recordRuleEvent(
          'Art. Iluminação',
          'Encadeamento com luzes de estrada (máximos)',
          'Utilizou os máximos na presença de outro veículo provocando encadeamento. Mude para médios (tecla L).',
          'very_grave',
          -pen.veryGrave,
          'MANDATORY_LIGHTS'
        );
      }
    }

    // 2. Lane discipline, solid lines, overtaking, turn signaling & side-road / ring-boulevard rules!
    const nearSideRoadMouth = this.sideRoads.some(
      (sr) => Math.abs(this.carZ - sr.z) <= sr.halfWidth + 5.2
    );
    const nearRightSideOpening = this.sideRoads.some(
      (sr) => sr.maxX > this.roadWidth / 2 + 2 && Math.abs(this.carZ - sr.z) <= sr.halfWidth + 5.2
    );
    const nearLeftSideOpening = this.sideRoads.some(
      (sr) => sr.minX < -(this.roadWidth / 2 + 2) && Math.abs(this.carZ - sr.z) <= sr.halfWidth + 5.2
    );

    // Evaluate turn signaling cleanly when leaving Main Boulevard into a Side Avenue (ZERO false infractions!)
    if (this.wasOnMainCorridor && !onMainCorridor && !activeRb && nearSideRoadMouth && this.turnEvalCooldown <= 0) {
      this.turnEvalCooldown = 5.0;
      const turnedRight = this.carX > 0;
      const signaledProperly = turnedRight ? this.blinkerRight : this.blinkerLeft;
      if (signaledProperly) {
        this.recordRuleEvent(
          'Sinalização',
          `Mudança de direção à ${turnedRight ? 'direita' : 'esquerda'} sinalizada`,
          'Sinalizou previamente a manobra de mudança de direção antes de entrar na via lateral.',
          'compliant',
          2
        );
      } else if (kmh > 4) {
        this.recordRuleEvent(
          'Sinalização',
          'Mudança de direção sem pisca',
          `Sinalize sempre com antecedência antes de virar à ${turnedRight ? 'direita (E)' : 'esquerda (Q)'}.`,
          'minor',
          -pen.minor
        );
      }
    }
    this.wasOnMainCorridor = onMainCorridor;

    const vehicleLabelPt = (v: TrafficVehicleVariant): string => {
      switch (v) {
        case 'bicycle':
          return 'velocípede';
        case 'motorcycle':
          return 'motociclo';
        case 'bus':
          return 'autocarro';
        case 'truck':
          return 'camião';
        case 'van':
          return 'carrinha';
        default:
          return 'veículo';
      }
    };

    // Post-fine recovery grace tracker: once fined (e.g. on shoulder/berma or over a solid line),
    // allow the driver to safely merge back onto their legal road lane before re-enabling lane/shoulder penalties!
    if (this.postFineRecoveryActive) {
      this.postFineGraceTimer = Math.max(0, this.postFineGraceTimer - dt);
      const backInLegalMainLane =
        !this.isCarOffRoad &&
        onMainCorridor &&
        this.carX >= 0.85 &&
        this.carX <= this.roadWidth / 2 - 0.55;
      const backInLegalSideOrRing = !this.isCarOffRoad && !onMainCorridor;
      if (backInLegalMainLane || backInLegalSideOrRing || this.postFineGraceTimer <= 0) {
        this.postFineRecoveryActive = false;
        this.postFineGraceTimer = 0;
      }
    }

    if (!activeRb && onMainCorridor) {
      const currentLane: 'right' | 'center' | 'left' =
        this.carX > 0.65 ? 'right' : this.carX < -0.55 ? 'left' : 'center';
      // Normalize yaw to -PI..PI to detect intentional left/right turns at junctions
      let normYaw = this.carYaw;
      while (normYaw > Math.PI) normYaw -= Math.PI * 2;
      while (normYaw < -Math.PI) normYaw += Math.PI * 2;
      const isTurningLeftIntoSideRoad = nearLeftSideOpening && normYaw > 0.28;
      const solidCenterLineHere = zone.noOvertake || this.route.lanesPerDirection === 2;
      const nearCrosswalkOrJunction =
        rules.noOvertakeAtCrosswalksAndJunctions &&
        (this.crosswalks.some((cw) => Math.abs(this.carZ - cw.z) < 18) ||
          (!nearLeftSideOpening && this.junctions.some((jn) => Math.abs(this.carZ - jn.z) < 18)) ||
          (!nearLeftSideOpening && this.stops.some((st) => Math.abs(this.carZ - st.z) < 18)));

      // Realistic Continuous Solid Line (Linha Contínua) wheel-contact detection!
      // Detects stepping on / straddling the painted solid center line (|carX| < 1.05) even before fully crossing!
      if (
        !this.postFineRecoveryActive &&
        !isTurningLeftIntoSideRoad &&
        !nearSideRoadMouth &&
        kmh > 8 &&
        Math.abs(this.carX) < 1.05 &&
        (solidCenterLineHere || nearCrosswalkOrJunction) &&
        this.solidLineCooldown <= 0
      ) {
        this.solidLineCooldown = 6.5;
        this.recordRuleEvent(
          signs.NO_OVERTAKE.code,
          solidCenterLineHere ? 'Pisou / transpôs linha contínua' : 'Ultrapassagem proibida em passadeira / cruzamento',
          solidCenterLineHere
            ? 'É proibido pisar ou transpor a linha longitudinal contínua que separa os sentidos de trânsito.'
            : 'É proibido pisar a linha divisória ou ultrapassar nas passadeiras, cruzamentos e entroncamentos.',
          'grave',
          -pen.grave,
          'NO_OVERTAKE'
        );
      }

      // On 2+2 multi-lane roads, validate dashed intra-direction lane changes across x = 3.85m (must signal with Q/E!)
      if (this.route.lanesPerDirection === 2 && this.carX > 0.8 && kmh > 10 && !this.postFineRecoveryActive) {
        const subLane = this.carX > 3.85 ? 'right' : 'center';
        if (this.prevLane === 'right' && subLane === 'center' && !this.blinkerLeft && this.turnEvalCooldown <= 0) {
          this.turnEvalCooldown = 3.5;
          this.recordRuleEvent(
            'Sinalização',
            'Mudança de via (linha descontínua) sem pisca esquerdo',
            'Ao cruzar a linha descontínua para a via da esquerda, sinalize sempre previamente com o pisca (Q).',
            'minor',
            -pen.minor
          );
        } else if (this.prevLane === 'center' && subLane === 'right' && !this.blinkerRight && this.turnEvalCooldown <= 0) {
          this.turnEvalCooldown = 3.5;
          this.recordRuleEvent(
            'Sinalização',
            'Retorno à via direita (linha descontínua) sem pisca',
            'Ao regressar à via mais à direita cruzando a linha descontínua, sinalize previamente com o pisca (E).',
            'minor',
            -pen.minor
          );
        }
        this.prevLane = subLane;
      }

      if (this.route.lanesPerDirection === 1 && this.prevLane !== 'left' && currentLane === 'left') {
        if (isTurningLeftIntoSideRoad || this.postFineRecoveryActive) {
          this.leftLaneEnteredWithSignal = this.blinkerLeft;
        } else {
          if (zone.noOvertake && this.solidLineCooldown <= 0) {
            this.solidLineCooldown = 6.5;
            this.recordRuleEvent(
              signs.NO_OVERTAKE.code,
              'Linha contínua / Proibição de ultrapassar',
              'Transpôs a linha longitudinal contínua ou o sinal de proibição de ultrapassar.',
              'grave',
              -pen.grave,
              'NO_OVERTAKE'
            );
          } else if (nearCrosswalkOrJunction && this.solidLineCooldown <= 0) {
            this.solidLineCooldown = 6.5;
            this.recordRuleEvent(
              signs.NO_OVERTAKE.code,
              'Ultrapassagem proibida em passadeira / cruzamento',
              'É proibido ultrapassar nas passadeiras para peões, cruzamentos e entroncamentos ou na sua proximidade.',
              'grave',
              -pen.grave,
              'NO_OVERTAKE'
            );
          } else {
            this.leftLaneEnteredWithSignal = this.blinkerLeft;
            if (!this.blinkerLeft && kmh > 8) {
              this.recordRuleEvent(
                'Sinalização',
                'Mudança de via (linha descontínua) sem pisca esquerdo',
                'Mudou para a faixa esquerda cruzando a linha descontínua sem acionar previamente o pisca (Q).',
                'minor',
                -pen.minor
              );
            }
          }
        }
      }

      // Check safe lateral clearance (>= 1.5 m) while passing bicycles in the same lane!
      for (const ai of this.aiCars) {
        if (ai.lane !== 'same' || ai.variant !== 'bicycle' || ai.overtakenChecked) continue;
        if (this.carZ < ai.z + 1.4 && this.carZ > ai.z - 2.6 && kmh > 8) {
          ai.overtakenChecked = true;
          const lateralGap = ai.x - this.carX - (1.85 + ai.rig.width) * 0.5;
          if (lateralGap < 1.15 && this.cyclistClearanceCooldown <= 0) {
            this.cyclistClearanceCooldown = 7.0;
            this.recordRuleEvent(
              'Ultrapassagem',
              'Distância lateral insuficiente ao velocípede',
              'Ao ultrapassar um velocípede, guarde distância lateral mínima de 1,5 m para segurança do ciclista.',
              'grave',
              -pen.grave
            );
          } else if (lateralGap >= 1.15 && (this.leftLaneEnteredWithSignal || this.blinkerLeft) && !ai.overtakenAwarded) {
            ai.overtakenAwarded = true;
            this.recordRuleEvent(
              signs.END_NO_OVERTAKE.code,
              'Ultrapassagem segura de velocípede',
              'Manteve distância lateral ≥ 1,5 m e sinalizou corretamente ao ultrapassar o ciclista.',
              'compliant',
              2,
              'END_NO_OVERTAKE'
            );
          }
        }
      }

      if (this.route.lanesPerDirection === 1 && this.prevLane === 'left' && currentLane === 'right') {
        if (!this.blinkerRight && kmh > 8 && !this.postFineRecoveryActive) {
          this.recordRuleEvent(
            'Sinalização',
            'Retorno à direita sem pisca direito',
            'Regressou à faixa da direita sem sinalizar com o pisca direito (E).',
            'minor',
            -pen.minor
          );
        } else if (this.blinkerRight && this.leftLaneEnteredWithSignal && !zone.noOvertake) {
          for (const ai of this.aiCars) {
            if (ai.lane === 'same' && !ai.overtakenAwarded && ai.z > this.carZ && ai.z - this.carZ < 55) {
              ai.overtakenAwarded = true;
              this.recordRuleEvent(
                signs.END_NO_OVERTAKE.code,
                `Ultrapassagem de ${vehicleLabelPt(ai.variant)} cumprida`,
                `Sinalizou à esquerda, ultrapassou o ${vehicleLabelPt(ai.variant)} em segurança e retomou a direita com pisca (E).`,
                'compliant',
                2,
                'END_NO_OVERTAKE'
              );
              break;
            }
          }
        }
        if (this.blinkerRight && this.carZ > this.route.finishZoneZ + 40) {
          this.blinkerRight = false;
        }
      }

      if (this.route.lanesPerDirection === 1 && currentLane !== 'center') {
        this.prevLane = currentLane;
      }

      if (!this.postFineRecoveryActive && this.carX < -0.55 && kmh > 10 && !isTurningLeftIntoSideRoad) {
        this.wrongWayTimer += dt;
        if (this.wrongWayTimer > 6.5 && this.wrongWayCooldown <= 0) {
          this.wrongWayTimer = 0;
          this.wrongWayCooldown = 8.0;
          this.recordRuleEvent(
            'Contramão',
            'Circulação prolongada na via contrária',
            'Regra geral deve circular sempre pela direita da faixa de rodagem.',
            'very_grave',
            -pen.veryGrave
          );
        }
      } else {
        this.wrongWayTimer = Math.max(0, this.wrongWayTimer - dt * 2);
      }

      const inParkingLayby = this.getParkingPocketAt(this.carX, this.carZ, 4) !== null;
      if (
        !this.postFineRecoveryActive &&
        !inParkingLayby &&
        !nearRightSideOpening &&
        this.carX > this.roadWidth / 2 - 0.15 &&
        kmh > 10 &&
        this.shoulderCooldown <= 0
      ) {
        this.shoulderCooldown = 5.5;
        this.recordRuleEvent(
          'Passeio',
          'Invasão da berma / passeio',
          'Os passeios destinam-se exclusivamente aos peões; mantenha-se na faixa de rodagem.',
          'minor',
          -pen.minor
        );
      }
    } else {
      this.prevLane = 'right';
      this.wrongWayTimer = 0;

      // Evaluate Side-Avenue STOP intersections when driving off the Main Boulevard!
      for (const ss of this.sideStops) {
        if (ss.evaluated) continue;
        const perpDist = ss.axis === 'x' ? Math.abs(this.carZ - ss.z) : Math.abs(this.carX - ss.x);
        if (perpDist > 4.6) continue;
        const signedAhead =
          ss.axis === 'x' ? (ss.x - this.carX) * ss.dir : (ss.z - this.carZ) * ss.dir;
        const movingToward =
          ss.axis === 'x'
            ? -Math.sin(this.carYaw) * ss.dir > 0.35
            : -Math.cos(this.carYaw) * ss.dir > 0.35;

        if (signedAhead <= 11.5 && signedAhead >= -1.2 && movingToward) {
          if (kmh < 2.2) {
            ss.stoppedDuration += dt;
            if (ss.stoppedDuration >= 1.0) {
              ss.evaluated = true;
              this.recordRuleEvent(
                signs.STOP.code,
                `STOP cumprido na via lateral`,
                `Efetuou a paragem obrigatória antes da linha transversal no ${ss.label}.`,
                'compliant',
                2,
                'STOP'
              );
            }
          } else {
            ss.stoppedDuration = Math.max(0, ss.stoppedDuration - dt * 0.8);
          }
        } else if (signedAhead < -1.8 && signedAhead > -9.0 && movingToward) {
          ss.evaluated = true;
          this.recordRuleEvent(
            signs.STOP.code,
            `Desrespeitou ${this.country.stopText} na via lateral`,
            `Não parou antes da linha transversal contínua no ${ss.label}.`,
            'very_grave',
            -pen.veryGrave,
            'STOP'
          );
        }
      }

      // Evaluate Right-Hand Lane Discipline on East & West Parallel Ring Boulevards
      const onEastRingNow = Math.abs(this.carX - SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 1.0;
      const onWestRingNow = Math.abs(this.carX + SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 1.0;
      if ((onEastRingNow || onWestRingNow) && !nearSideRoadMouth && kmh > 12) {
        const ringCenter = onEastRingNow ? SIDE_AVE_X : -SIDE_AVE_X;
        const localX = this.carX - ringCenter;
        const fwdZ = -Math.cos(this.carYaw);
        const onWrongSideOfRing =
          (fwdZ < -0.55 && localX < -0.75) || (fwdZ > 0.55 && localX > 0.75);
        if (onWrongSideOfRing) {
          this.ringWrongWayTimer += dt;
          if (this.ringWrongWayTimer > 5.5 && this.ringWrongWayCooldown <= 0) {
            this.ringWrongWayTimer = 0;
            this.ringWrongWayCooldown = 8.5;
            this.recordRuleEvent(
              'Contramão',
              'Contramão na avenida paralela',
              'Mantenha-se sempre na faixa da direita conforme o sentido de marcha na avenida paralela.',
              'very_grave',
              -pen.veryGrave
            );
          }
        } else {
          this.ringWrongWayTimer = Math.max(0, this.ringWrongWayTimer - dt * 2);
        }
      } else {
        this.ringWrongWayTimer = 0;
      }
    }

    // 3. Roundabout Evaluation (C4 / D4 + A33a / B1 + Velocidade + Proibição de Parar + Pisca Saída!)
    for (const rb of this.roundabouts) {
      if (rb.evaluated) continue;

      const entryZ = rb.centerZ + rb.outerRadius;
      const exitZ = rb.centerZ - rb.outerRadius;
      const distFromRbCenter = Math.hypot(this.carX, this.carZ - rb.centerZ);
      const nearRbCorridor = Math.abs(this.carX) <= rb.outerRadius + 4.5;

      if (!rb.entered && nearRbCorridor && this.carZ <= entryZ + 12 && this.carZ >= entryZ - 1.5) {
        const threateningCar = this.aiCars.some(
          (ai) =>
            ai.lane === 'roundabout' &&
            ai.rbCenterZ === rb.centerZ &&
            ai.z > rb.centerZ + 1 &&
            ai.x < 3.5 &&
            ai.x > -rb.outerRadius
        );
        if (threateningCar && kmh < 12) {
          rb.yieldedToCirculating = true;
        }
      }

      if (!rb.entered && distFromRbCenter <= rb.outerRadius - 0.5) {
        rb.entered = true;
        const cutOff =
          rules.yieldToRoundaboutTraffic &&
          this.aiCars.some((ai) => {
            if (ai.lane !== 'roundabout' || ai.rbCenterZ !== rb.centerZ) return false;
            const d = Math.hypot(ai.x - this.carX, ai.z - this.carZ);
            return d < 9.5 && ai.x < this.carX + 1.5 && kmh > 18;
          });
        if (cutOff) {
          rb.cutOffCirculating = true;
          this.recordRuleEvent(
            signs.YIELD.code,
            'Não cedeu passagem na rotunda',
            `Ao entrar na ${rb.label}, deve ceder passagem a todos os veículos que nela circulam.`,
            'grave',
            -pen.grave,
            'YIELD'
          );
        }
      }

      if (rb.entered && distFromRbCenter <= rb.outerRadius + 1.5) {
        if (this.carX > 3.2 && Math.abs(this.carZ - rb.centerZ) < rb.innerRadius + 3) {
          rb.wentRightSide = true;
        }
        if (this.carX < -3.2 && !rb.wentRightSide && !rb.wentWrongWay) {
          rb.wentWrongWay = true;
          this.recordRuleEvent(
            signs.ROUNDABOUT.code,
            'Sentido contrário na rotunda',
            `Contornou a placa central da ${rb.label} pela esquerda (sentido giratório obrigatório pela direita).`,
            'very_grave',
            -pen.veryGrave,
            'ROUNDABOUT'
          );
        }

        if (kmh > this.country.speeds.roundaboutMax + 7 && !rb.speedViolated) {
          rb.speedViolated = true;
          this.recordRuleEvent(
            signs.ROUNDABOUT_AHEAD.code,
            `Velocidade excessiva na rotunda (${Math.round(kmh)} km/h)`,
            `Reduza para ≤ ${this.country.speeds.roundaboutMax} km/h ao contornar a ${rb.label}.`,
            'medium',
            -pen.medium,
            'ROUNDABOUT_AHEAD'
          );
        }

        // CV Manual p. 23: Proibido parar ou estacionar nas rotundas!
        if (rules.noStopInRoundabout && !rb.stoppedIllegally && kmh < 1.2) {
          const blockedByCar = this.aiCars.some(
            (ai) => ai.lane === 'roundabout' && Math.hypot(ai.x - this.carX, ai.z - this.carZ) < 8.5
          );
          if (!blockedByCar) {
            rb.illegalStopTimer += dt;
            if (rb.illegalStopTimer >= 3.0) {
              rb.stoppedIllegally = true;
              this.recordRuleEvent(
                signs.NO_STOP_PARK.code,
                'Paragem proibida no interior da rotunda',
                'De um modo geral é proibido parar ou estacionar nas rotundas e placas centrais.',
                'medium',
                -pen.medium,
                'NO_STOP_PARK'
              );
            }
          }
        } else {
          rb.illegalStopTimer = 0;
        }

        if (this.blinkerRight && (this.carZ < rb.centerZ + 4.5 || Math.abs(this.carX) > 4.5)) {
          rb.signaledExit = true;
        }
      }

      const exitedNorth = this.carZ < exitZ - 2.5 && Math.abs(this.carX) < 9.5;
      const exitedEast = this.carX > rb.outerRadius + 2.5 && Math.abs(this.carZ - rb.centerZ) < 9.5;
      const exitedWest = this.carX < -(rb.outerRadius + 2.5) && Math.abs(this.carZ - rb.centerZ) < 9.5;

      if (rb.entered && (exitedNorth || exitedEast || exitedWest)) {
        rb.evaluated = true;
        if (!rb.wentWrongWay && !rb.cutOffCirculating) {
          if (rb.signaledExit) {
            this.recordRuleEvent(
              signs.ROUNDABOUT.code,
              'Rotunda cumprida com excelência',
              `Contornou a ${rb.label} no sentido giratório correto, cedeu passagem e sinalizou a saída (E).`,
              'compliant',
              2,
              'ROUNDABOUT'
            );
          } else {
            this.recordRuleEvent(
              signs.ROUNDABOUT.code,
              'Saiu da rotunda sem pisca direito',
              `Sinalize sempre a saída da ${rb.label} com o indicador direito (E).`,
              'minor',
              -pen.minor,
              'ROUNDABOUT'
            );
          }
        }
        if (this.blinkerRight) this.blinkerRight = false;
      }
    }

    // 4. Entroncamentos & Unsignalized Crossroads Evaluation (Regra da Direita — CV Manual p. 35)
    for (const jn of this.junctions) {
      if (jn.evaluated || !onMainCorridor) continue;

      const sideCar = this.aiCars.find((a) => a.junctionId === jn.id);
      if (jn.priorityFromRight && rules.priorityRightUnsignalized && sideCar && sideCar.lane === 'junction_right') {
        const carNearConflict = sideCar.x > -2.5 && sideCar.x < 14.5;
        if (carNearConflict && this.carZ <= jn.z + 18 && this.carZ >= jn.z + 3.5 && kmh < 18) {
          jn.yieldedCleanly = true;
        }

        if (this.carZ < jn.z + 3.2 && this.carZ > jn.z - 3.5) {
          if (sideCar.x > 0.5 && sideCar.x < 11.0 && kmh > 25) {
            jn.evaluated = true;
            const signT: SignType = jn.kind === 't_right' ? 'T_JUNCTION_RIGHT' : 'YIELD';
            this.recordRuleEvent(
              signs[signT].code,
              'Não cedeu prioridade à direita',
              `Avançou no ${jn.label} sem ceder passagem ao veículo motorizado que se apresentava pela DIREITA.`,
              'grave',
              -pen.grave,
              signT
            );
          }
        }
      }

      if (this.carZ < jn.z - 8.0) {
        jn.evaluated = true;
        if (jn.priorityFromRight && jn.yieldedCleanly) {
          const signT: SignType = jn.kind === 't_right' ? 'T_JUNCTION_RIGHT' : 'CROSSROAD';
          this.recordRuleEvent(
            signs[signT].code,
            'Prioridade respeitada',
            `Abrandou e cedeu passagem ao veículo da direita no ${jn.label}.`,
            'compliant',
            2,
            signT
          );
        } else if (jn.kind === 't_left' && kmh <= zone.limitKmh + 5) {
          this.recordRuleEvent(
            signs.T_JUNCTION_LEFT.code,
            'Entroncamento à esquerda cumprido',
            'Manteve velocidade moderada e vigilância ao passar o entroncamento à esquerda.',
            'compliant',
            2,
            'T_JUNCTION_LEFT'
          );
        }
      }
    }

    // 5. STOP Sign Checkpoints (B23 CV / B2 PT / R-1 BR -> Contraordenação Muito Grave!)
    for (const st of this.stops) {
      if (st.evaluated || !onMainCorridor) continue;
      if (this.carZ <= st.z + 13.5 && this.carZ >= st.z - 1.2) {
        if (kmh < 2.2) {
          st.stoppedDuration += dt;
          if (st.stoppedDuration >= 1.1) {
            st.evaluated = true;
            this.recordRuleEvent(
              signs.STOP.code,
              `Paragem obrigatória ${this.country.stopText} cumprida`,
              `Imobilizou completamente o veículo antes da linha transversal contínua no ${st.label}.`,
              'compliant',
              2,
              'STOP'
            );
          }
        } else {
          st.stoppedDuration = Math.max(0, st.stoppedDuration - dt * 0.8);
        }
      } else if (this.carZ < st.z - 1.8) {
        st.evaluated = true;
        this.recordRuleEvent(
          signs.STOP.code,
          `Desrespeitou sinal ${this.country.stopText}`,
          `Não efetuou paragem obrigatória antes da linha transversal contínua no ${st.label}.`,
          'very_grave',
          -pen.veryGrave,
          'STOP'
        );
      }
    }

    // 6. Traffic Lights Checkpoints (CV Manual p. 45 -> Luz vermelha = Contraordenação MUITO GRAVE!)
    for (const tl of this.trafficLights) {
      if (tl.evaluated || !onMainCorridor) continue;

      if (this.carZ <= tl.z + 16 && this.carZ >= tl.z - 0.5 && tl.state === 'red' && kmh < 3.0) {
        tl.waitedCleanly = true;
      }

      if (this.carZ < tl.z - 1.4) {
        tl.evaluated = true;
        if (tl.state === 'red') {
          this.recordRuleEvent(
            'Semáforo',
            'Avançou semáforo vermelho',
            'O desrespeito da obrigação de parar imposta pela luz vermelha é Contraordenação Muito Grave.',
            'very_grave',
            -pen.veryGrave
          );
        } else if (tl.waitedCleanly) {
          this.recordRuleEvent(
            'Semáforo',
            'Semáforo respeitado',
            'Parou antes da linha transversal e aguardou a luz verde para avançar.',
            'compliant',
            2
          );
        }
      }
    }

    // 7. Pedestrian Crosswalks (D19b CV / H7 PT / A-32b BR -> CV Manual p. 44: Contraordenação GRAVE!)
    for (const cw of this.crosswalks) {
      if (cw.evaluated || !onMainCorridor) continue;
      const pedInPath = cw.pedestrianActive && cw.pedestrianX > -1.4 && cw.pedestrianX < 5.1;

      if (pedInPath && this.carZ <= cw.z + 18 && this.carZ >= cw.z + 2.0 && kmh < 4.5) {
        cw.yieldedCleanly = true;
      }

      if (this.carZ < cw.z + 1.6 && this.carZ > cw.z - 2.2) {
        if (pedInPath && kmh > 6.0) {
          cw.evaluated = true;
          this.recordRuleEvent(
            signs.PEDESTRIAN_CROSSING.code,
            'Não cedeu passagem ao peão na passadeira',
            'O desrespeito pelo trânsito de peões nas passagens assinaladas é Contraordenação Grave.',
            'grave',
            -pen.grave,
            'PEDESTRIAN_CROSSING'
          );
        }
      } else if (this.carZ < cw.z - 2.6) {
        cw.evaluated = true;
        if (cw.yieldedCleanly || cw.pedestrianCrossed) {
          this.recordRuleEvent(
            signs.PEDESTRIAN_CROSSING.code,
            'Cedência exemplar ao peão',
            'Abrandou e cedeu passagem ao peão na passagem assinalada.',
            'compliant',
            2,
            'PEDESTRIAN_CROSSING'
          );
        }
      }
    }

    // 8. Roadwork Cones & Zone Completion (A23 — Sinal Temporário)
    for (const cone of this.cones) {
      if (cone.hit) continue;
      const dx = this.carX - cone.x;
      const dz = this.carZ - cone.z;
      if (Math.abs(dx) < 1.15 && Math.abs(dz) < 2.2) {
        cone.hit = true;
        cone.mesh.rotation.z = -1.2;
        cone.mesh.position.x += 0.9;
        this.audio.playCollisionSound();
        const rw = this.roadworks.find((r) => r.id === cone.zoneId);
        if (rw) {
          rw.conesHit.add(cone.idx);
          if (rw.conesHit.size === 1) {
            this.recordRuleEvent(
              signs.ROADWORKS.code,
              'Derrubou sinalização de obras na via',
              'Colidiu com cone temporário na zona de trabalhos na via.',
              'medium',
              -pen.medium,
              'ROADWORKS'
            );
          }
        }
      }
    }

    for (const rw of this.roadworks) {
      if (!rw.evaluated && onMainCorridor && this.carZ < rw.endZ - 8) {
        rw.evaluated = true;
        if (rw.conesHit.size === 0 && !this.roadworkRewarded) {
          this.roadworkRewarded = true;
          this.recordRuleEvent(
            signs.ROADWORKS.code,
            'Zona de obras ultrapassada em segurança',
            'Respeitou a sinalização temporária sem derrubar cones nem exceder o limite.',
            'compliant',
            2,
            'ROADWORKS'
          );
        }
      }
    }

    // 9. Safe Following Distance (CV Manual p. 33) — physical vehicle collisions & fault attribution are handled in resolvePhysicalVehicleCollisions()
    for (const ai of this.aiCars) {
      const dx = this.carX - ai.x;
      if (
        ai.lane === 'same' &&
        !activeRb &&
        Math.abs(dx) < (1.85 + ai.rig.width) * 0.55 &&
        this.carZ > ai.z &&
        this.carZ - ai.z < ai.rig.length * 0.5 + 8.5 &&
        kmh > 32 &&
        this.tailgateCooldown <= 0
      ) {
        this.tailgateTimer += dt;
        if (this.tailgateTimer > 2.2) {
          this.tailgateTimer = 0;
          this.tailgateCooldown = 10.0;
          this.recordRuleEvent(
            'Segurança',
            'Distância de segurança insuficiente',
            'Mantenha distância suficiente para parar no espaço livre e visível à sua frente.',
            'medium',
            -pen.medium
          );
        }
      }
    }

    // 10. Parking Zones & Finish Parking Bay Evaluation (Assistente de Estacionamento)
    this.updateParkingAssistant(dt, onMainCorridor);
  }

  private updateParkingAssistant(dt: number, onMainCorridor: boolean): void {
    const kmh = Math.abs(this.speedMs) * 3.6;
    const signs = this.country.signs;
    const pen = this.country.rules.penalties;

    // Find closest active parking zone on or adjacent to the main corridor
    let activeZone: ParkingZone | null = null;
    let bestScoreDist = Infinity;

    if (onMainCorridor || this.getParkingPocketAt(this.carX, this.carZ, 6) !== null) {
      for (const pz of this.route.parkingZones) {
        const dzAhead = this.carZ - pz.centerZ; // positive while approaching from South (+Z -> -Z)
        if (dzAhead <= pz.entryTriggerDist && dzAhead >= -15) {
          const d = Math.abs(dzAhead);
          if (d < bestScoreDist) {
            bestScoreDist = d;
            activeZone = pz;
          }
        }
      }
    }

    // Check finish overshoot even if outside active trigger window
    const finishZ = this.route.finishZoneZ;
    if (onMainCorridor && this.carZ < finishZ - 26) {
      this.recordRuleEvent(
        signs.PARKING_END.code,
        'Não estacionou na meta final',
        'Ultrapassou a zona de estacionamento final sem parar na baía assinalada.',
        'minor',
        -pen.minor,
        'PARKING_END'
      );
      this.finishExam();
      return;
    }

    if (!activeZone) {
      this.activeParkingAssist = null;
      this.parkingAssistant.hide();
      return;
    }

    // Track right blinker usage on approach / entry (normative requirement before parking)
    if (this.blinkerRight) {
      this.parkingSignaledIds.add(activeZone.id);
      if (activeZone.isFinishBay) {
        this.enteredFinishWithSignal = true;
      }
    }

    const dxFromBay = this.carX - activeZone.bayCenterX; // + = too far right (curb), - = left (road)
    const dzFromBay = this.carZ - activeZone.centerZ; // + = still before center, - = past center

    // Smallest signed angle relative to parallel road heading (yaw = 0 facing -Z)
    let yawErrRad = this.carYaw;
    while (yawErrRad > Math.PI) yawErrRad -= Math.PI * 2;
    while (yawErrRad < -Math.PI) yawErrRad += Math.PI * 2;
    const headingErrorDeg = Math.round((yawErrRad * 180) / Math.PI);
    const absHeadingDeg = Math.abs(headingErrorDeg);

    const lateralTolerance = Math.max(0.72, activeZone.bayWidth / 2 - 0.62);
    const longTolerance = Math.max(2.35, activeZone.bayLength / 2 - 2.15);

    const insideLateral = Math.abs(dxFromBay) <= lateralTolerance;
    const insideLongitudinal = Math.abs(dzFromBay) <= longTolerance;
    const insideLines = insideLateral && insideLongitudinal;
    const parallelAngle = absHeadingDeg <= 11;
    const blinkerRightOk = this.blinkerRight || this.parkingSignaledIds.has(activeZone.id);
    const stopped = kmh < 2.2;
    const lowSpeedOrStopped = insideLines ? stopped : kmh <= 26;

    // Continuous 0..100 alignment score
    const latScore = THREE.MathUtils.clamp(1 - Math.abs(dxFromBay) / (activeZone.bayWidth * 0.95), 0, 1);
    const longScore = THREE.MathUtils.clamp(1 - Math.abs(dzFromBay) / (activeZone.bayLength * 1.15), 0, 1);
    const angScore = THREE.MathUtils.clamp(1 - absHeadingDeg / 35, 0, 1);
    const alignmentPct = Math.round((latScore * 0.42 + longScore * 0.30 + angScore * 0.28) * 100);

    const completed = this.parkingCompletedIds.has(activeZone.id);
    let holdTimer = this.parkingHoldTimers.get(activeZone.id) ?? 0;

    let phase: ParkingAssistSnapshot['phase'] = 'approaching';
    let steeringAdvice: ParkingAssistSnapshot['steeringAdvice'] = 'straight';
    let instruction = 'Siga as trajetórias no chão até à baía de estacionamento.';

    if (completed) {
      phase = 'parked';
      steeringAdvice = 'straight';
      instruction = 'Estacionamento validado! Ligue o pisca esquerdo (Q) para retomar a via.';
      holdTimer = 0.9;
    } else if (insideLines && parallelAngle) {
      phase = 'aligned_stop';
      steeringAdvice = 'stop';
      if (stopped) {
        holdTimer += dt;
        instruction = 'Excelente alinhamento — mantenha o carro imobilizado para validar.';
      } else {
        holdTimer = Math.max(0, holdTimer - dt * 2);
        instruction = 'Carro alinhado na baía — imobilize totalmente o veículo.';
      }
    } else if (Math.abs(dzFromBay) < activeZone.bayLength * 0.95 || Math.abs(dxFromBay) < 2.6) {
      phase = 'aligning';
      holdTimer = Math.max(0, holdTimer - dt * 2);

      if (dzFromBay < -longTolerance) {
        steeringAdvice = dxFromBay < -0.35 ? 'right' : dxFromBay > 0.35 ? 'left' : 'straight';
        instruction = 'Ultrapassou o centro — recue suavemente (S / ↓) seguindo as guias.';
      } else if (!insideLateral) {
        if (dxFromBay < -lateralTolerance) {
          steeringAdvice = 'right';
          instruction = !blinkerRightOk
            ? 'Ligue o pisca direito (E) e vire suavemente à direita para entrar na baía.'
            : 'Vire suavemente à direita seguindo as linhas luminosas no pavimento.';
        } else {
          steeringAdvice = 'left';
          instruction = 'Afastar ligeiramente do passeio — vire um pouco à esquerda.';
        }
      } else if (!parallelAngle) {
        steeringAdvice = yawErrRad < 0 ? 'left' : 'right';
        instruction =
          yawErrRad < 0
            ? 'Endireite a direção para a esquerda até ficar paralelo ao passeio.'
            : 'Endireite a direção para a direita até ficar paralelo ao passeio.';
      } else {
        steeringAdvice = 'straight';
        instruction = 'Avance devagar até alinhar a frente com a barra de paragem.';
      }
    } else {
      phase = 'approaching';
      holdTimer = Math.max(0, holdTimer - dt * 2);
      steeringAdvice = dxFromBay < -1.1 ? 'right' : 'straight';
      instruction = !blinkerRightOk
        ? 'Zona de estacionamento à frente — ligue o pisca direito (E) e abrande.'
        : 'Pisca ativo! Abrande e acompanhe o corredor luminoso até à baía.';
    }

    // Complete parking when held stationary inside bay
    const finishFallbackStop =
      activeZone.isFinishBay &&
      this.carZ <= finishZ + 9 &&
      this.carZ >= finishZ - 10 &&
      this.carX > 0.6 &&
      stopped;

    if (!completed && ((insideLines && parallelAngle && stopped) || finishFallbackStop)) {
      if (finishFallbackStop && !(insideLines && parallelAngle)) {
        holdTimer += dt;
      }
      if (holdTimer >= 0.85) {
        this.parkingCompletedIds.add(activeZone.id);
        this.parkingHoldTimers.set(activeZone.id, 0.9);
        if (activeZone.isFinishBay) {
          if (blinkerRightOk && insideLines && parallelAngle) {
            this.recordRuleEvent(
              signs.PARKING_END.code,
              'Estacionamento final alinhado e sinalizado',
              'Sinalizou à direita (E), alinhou paralelamente nas linhas e imobilizou com precisão.',
              'compliant',
              3,
              'PARKING_END'
            );
          } else if (blinkerRightOk) {
            this.recordRuleEvent(
              signs.PARKING_END.code,
              'Estacionamento final sinalizado',
              'Sinalizou à direita (E) e imobilizou corretamente na baía de estacionamento autorizado.',
              'compliant',
              2,
              'PARKING_END'
            );
          }
          this.finishExam();
          return;
        } else {
          if (blinkerRightOk) {
            this.recordRuleEvent(
              signs.PARKING_END.code,
              'Estacionamento paralelo exemplar',
              'Sinalizou à direita (E), respeitou as marcas da baía e alinhou paralelo ao passeio.',
              'compliant',
              3,
              'PARKING_END'
            );
          } else {
            this.recordRuleEvent(
              signs.PARKING_END.code,
              'Estacionado sem pisca direito',
              'Alinhou bem na baía, mas esqueceu o pisca direito (E) antes de encostar.',
              'minor',
              -pen.minor,
              'PARKING_END'
            );
          }
        }
      }
    }

    this.parkingHoldTimers.set(activeZone.id, holdTimer);

    const snapshot: ParkingAssistSnapshot = {
      zoneId: activeZone.id,
      zoneLabel: activeZone.label,
      isFinishBay: activeZone.isFinishBay,
      enabled: this.parkingAssistEnabled,
      phase,
      steeringAdvice,
      instruction,
      alignmentPct,
      lateralOffsetCm: Math.round(dxFromBay * 100),
      headingErrorDeg,
      distanceToCenterM: Number(dzFromBay.toFixed(1)),
      checks: {
        blinkerRight: blinkerRightOk,
        insideLines,
        parallelAngle,
        lowSpeedOrStopped,
      },
      holdProgress: THREE.MathUtils.clamp(holdTimer / 0.85, 0, 1),
      completed: this.parkingCompletedIds.has(activeZone.id),
    };

    this.activeParkingAssist = snapshot;

    if (this.parkingAssistEnabled) {
      this.parkingAssistant.update(
        dt,
        this.elapsedSec,
        activeZone,
        snapshot,
        this.carX,
        this.carZ,
        this.carYaw,
        this.steerInput,
        this.speedMs
      );
    } else {
      this.parkingAssistant.hide();
    }
  }

  private finishExam(): void {
    this.captureReplayFrame(true);
    this.phase = 'finished';
    this.speedMs = 0;
    this.audio.setHorn(false);
    this.audio.updateEngine(0, 0, 0, false);

    if (this.graveCollisions >= 2) {
      this.disqualifiedReason = 'Duas ou mais colisões graves durante a prova prática.';
    } else if (this.score < this.country.rules.passScore) {
      this.disqualifiedReason = `Pontuação final (${this.score} pts) inferior ao mínimo exigido de ${this.country.rules.passScore} pontos (${this.country.name}).`;
    } else {
      this.disqualifiedReason = null;
    }

    this.emitHud();
    this.emitReplaySnapshot();
  }

  private updateCamera(dt: number): void {
    // GTA-style Dramatic Cinematic Camera during Dual-Officer Police Intervention & Tow Truck Impound!
    if (this.policeSeq) {
      const seq = this.policeSeq;
      const targetFov =
        seq.kind === 'arrest' && (seq.arrestStage === 'tow_arrive' || seq.arrestStage === 'tow_depart')
          ? 58
          : 54;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
        this.camera.updateProjectionMatrix();
      }

      if (seq.kind === 'arrest' && seq.arrestStage === 'game_over') {
        // Dramatic GTA orbit tracking the departing Police Cruiser + Tow Truck convoy!
        const convoyCenter = this.policeCruiserRig.root.position
          .clone()
          .lerp(this.towTruckRig.root.position, 0.5);
        const orbitAng = seq.playerCarYawAtStop + 0.65 + seq.stageTimer * 0.22;
        const rad = 8.4;
        const cx = convoyCenter.x + Math.sin(orbitAng) * rad;
        const cz = convoyCenter.z + Math.cos(orbitAng) * rad;
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, cx, 3.0, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, 2.85, 3.0, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, cz, 3.0, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, convoyCenter.x, 4.5, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, 1.35, 4.5, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, convoyCenter.z, 4.5, dt);
      } else if (seq.kind === 'arrest' && (seq.arrestStage === 'tow_arrive' || seq.arrestStage === 'tow_depart')) {
        // Wide dramatic angle showing the Flatbed Tow Truck winching/hauling player's car AND the Police Cruiser!
        const camWorld = this.playerLocalToWorld(-6.8, 3.25, 5.4);
        const focusWorld =
          seq.arrestStage === 'tow_depart' && seq.stageTimer > 1.35
            ? this.towTruckRig.root.position.clone().lerp(this.policeCruiserRig.root.position, 0.35)
            : this.playerLocalToWorld(-0.8, 1.25, -3.2);

        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, camWorld.x, 3.6, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, camWorld.y, 3.6, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, camWorld.z, 3.6, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, focusWorld.x, 4.6, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, 1.35, 4.6, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, focusWorld.z, 4.6, dt);
      } else {
        // Over-the-shoulder / cinematic side angle framing BOTH Officer 1 at the window, Patrol Car, & Officer 2 halting traffic!
        const camWorld = this.playerLocalToWorld(-5.15, 2.55, 5.15);
        const focusWorld =
          seq.kind === 'arrest' &&
          (seq.arrestStage === 'escort_to_cruiser' || seq.arrestStage === 'detain_inside')
            ? seq.cruiserRearDoorSpot.clone().lerp(seq.driverPos, 0.45)
            : this.playerLocalToWorld(-1.55, 1.18, 0.65);

        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, camWorld.x, 4.2, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, camWorld.y, 4.2, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, camWorld.z, 4.2, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, focusWorld.x, 5.0, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, 1.18, 5.0, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, focusWorld.z, 5.0, dt);
      }

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.phase === 'menu') {
      this.menuOrbitAngle += dt * 0.18;
      const radius = 8.4;
      const tx = this.carX + Math.sin(this.menuOrbitAngle) * radius;
      const tz = this.carZ + Math.cos(this.menuOrbitAngle) * radius * 0.88 + 1.2;
      const ty = 2.85 + Math.sin(this.menuOrbitAngle * 0.7) * 0.3;

      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, tx, 4, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, ty, 4, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, tz, 4, dt);
      this.camera.position.copy(this.camPos);

      _vecA.set(this.carX, 1.15, this.carZ - 1.5);
      this.camera.lookAt(_vecA);
      return;
    }

    // 3D Replay Multi-Angle Inspection Camera (Chase / Aerial Bird's-Eye / 360° Orbit / Cockpit)
    if (this.phase === 'replay') {
      const sinY = Math.sin(this.carYaw);
      const cosY = Math.cos(this.carYaw);
      const targetFov =
        this.replayCameraPreset === 'cockpit'
          ? 66
          : this.replayCameraPreset === 'aerial'
            ? 52
            : 58;
      const desiredNear = this.replayCameraPreset === 'cockpit' ? 0.08 : 0.15;
      if (Math.abs(this.camera.fov - targetFov) > 0.05 || Math.abs(this.camera.near - desiredNear) > 0.005) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
        this.camera.near = desiredNear;
        this.camera.updateProjectionMatrix();
      }

      if (this.replayCameraPreset === 'aerial') {
        const distBack = 9.5;
        const height = 18.0;
        _vecA.set(this.carX + sinY * distBack, height, this.carZ + cosY * distBack);
        _vecB.set(this.carX - sinY * 6.5, 0.5, this.carZ - cosY * 6.5);
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecA.x, 6.5, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecA.y, 6.5, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecA.z, 6.5, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecB.x, 7.5, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecB.y, 7.5, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecB.z, 7.5, dt);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      } else if (this.replayCameraPreset === 'orbit') {
        this.replayOrbitAngle += dt * 0.34;
        const radius = 8.8;
        const tx = this.carX + Math.sin(this.carYaw + this.replayOrbitAngle) * radius;
        const tz = this.carZ + Math.cos(this.carYaw + this.replayOrbitAngle) * radius;
        const ty = 3.8;
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, tx, 5.5, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, ty, 5.5, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, tz, 5.5, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, this.carX, 7, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, 1.2, 7, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, this.carZ, 7, dt);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      } else if (this.replayCameraPreset === 'cockpit') {
        const localX = -0.35;
        const localY = 1.23;
        const localZ = -0.05;
        _vecA.set(
          this.carX + localX * cosY + localZ * sinY,
          localY,
          this.carZ - localX * sinY + localZ * cosY
        );
        _vecB.set(
          this.carX + localX * cosY * 0.25 - sinY * 38,
          1.14,
          this.carZ - localX * sinY * 0.25 - cosY * 38
        );
        this.camera.position.copy(_vecA);
        this.camera.lookAt(_vecB);
      } else {
        const distBack = 7.8;
        const height = 3.25;
        _vecA.set(this.carX + sinY * distBack, height, this.carZ + cosY * distBack);
        _vecB.set(this.carX - sinY * 18, 1.35, this.carZ - cosY * 18);
        this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecA.x, 7.5, dt);
        this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecA.y, 7.5, dt);
        this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecA.z, 7.5, dt);
        this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecB.x, 9, dt);
        this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecB.y, 9, dt);
        this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecB.z, 9, dt);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLook);
      }

      const sunDir = this.skyMat.uniforms.sunDir.value as THREE.Vector3;
      this.sunLight.position.set(
        this.carX + sunDir.x * 60,
        Math.max(22, sunDir.y * 75),
        this.carZ - 12 + sunDir.z * 60
      );
      this.sunLight.target.position.set(this.carX, 0, this.carZ - 14);
      this.sunLight.target.updateMatrixWorld();
      return;
    }

    const sinY = Math.sin(this.carYaw);
    const cosY = Math.cos(this.carYaw);
    const kmh = Math.abs(this.speedMs) * 3.6;

    const targetFov =
      this.cameraMode === 'cockpit'
        ? 66
        : this.cameraMode === 'aerial'
          ? 52
          : 58 + Math.min(kmh / 100, 1) * 9;
    const desiredNear = this.cameraMode === 'cockpit' ? 0.08 : 0.15;
    if (Math.abs(this.camera.fov - targetFov) > 0.05 || Math.abs(this.camera.near - desiredNear) > 0.005) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.near = desiredNear;
      this.camera.updateProjectionMatrix();
    }

    // Animate interior left blinker stalk & cabin ambient lighting based on time of day
    const targetStalkZ = this.blinkerLeft ? -0.22 : this.blinkerRight ? 0.22 : 0;
    this.playerRig.leftStalkPivot.rotation.z = THREE.MathUtils.damp(
      this.playerRig.leftStalkPivot.rotation.z,
      targetStalkZ,
      14,
      dt
    );
    this.playerRig.interiorAmbientMat.emissiveIntensity =
      this.timeOfDay === 'dusk' ? 1.15 : this.timeOfDay === 'golden' ? 0.55 : 0.25;

    if (this.cameraMode === 'chase') {
      const distBack = 7.6;
      const height = 3.15;
      _vecA.set(this.carX + sinY * distBack, height, this.carZ + cosY * distBack);
      _vecB.set(this.carX - sinY * 18, 1.35, this.carZ - cosY * 18);

      const lambda = 7.5;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecA.x, lambda, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecA.y, lambda, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecA.z, lambda, dt);

      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecB.x, lambda + 2, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecB.y, lambda + 2, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecB.z, lambda + 2, dt);

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else if (this.cameraMode === 'aerial') {
      const distBack = 9.5;
      const height = 18.5;
      _vecA.set(this.carX + sinY * distBack, height, this.carZ + cosY * distBack);
      _vecB.set(this.carX - sinY * 6.5, 0.5, this.carZ - cosY * 6.5);

      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vecA.x, 6.5, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vecA.y, 6.5, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vecA.z, 6.5, dt);

      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vecB.x, 7.5, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vecB.y, 7.5, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vecB.z, 7.5, dt);

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else if (this.cameraMode === 'orbit') {
      this.liveOrbitAngle += dt * 0.34;
      const radius = 9.2;
      const tx = this.carX + Math.sin(this.carYaw + this.liveOrbitAngle) * radius;
      const tz = this.carZ + Math.cos(this.carYaw + this.liveOrbitAngle) * radius;
      const ty = 4.0;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, tx, 5.5, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, ty, 5.5, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, tz, 5.5, dt);
      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, this.carX, 7, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, 1.2, 7, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, this.carZ, 7, dt);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
    } else if (this.cameraMode === 'cockpit') {
      // Realistic driver eye position behind steering wheel with crystal-clear panoramic view through windshield + live rearview mirror!
      const localX = -0.35;
      const localY = 1.23;
      const localZ = -0.05;
      _vecA.set(
        this.carX + localX * cosY + localZ * sinY,
        localY,
        this.carZ - localX * sinY + localZ * cosY
      );
      _vecB.set(
        this.carX + localX * cosY * 0.25 - sinY * 38,
        1.14,
        this.carZ - localX * sinY * 0.25 - cosY * 38
      );

      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    } else {
      const localY = 1.32;
      const localZ = -0.95;
      _vecA.set(this.carX + localZ * sinY, localY, this.carZ + localZ * cosY);
      _vecB.set(this.carX - sinY * 36, 1.18, this.carZ - cosY * 36);

      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    }

    const sunDir = this.skyMat.uniforms.sunDir.value as THREE.Vector3;
    this.sunLight.position.set(
      this.carX + sunDir.x * 60,
      Math.max(22, sunDir.y * 75),
      this.carZ - 12 + sunDir.z * 60
    );
    this.sunLight.target.position.set(this.carX, 0, this.carZ - 14);
    this.sunLight.target.updateMatrixWorld();
  }

  private renderCockpitMirrors(isReversing: boolean): void {
    if (!this.renderer || !this.rearviewRT) return;
    const needCockpitMirrors = this.cameraMode === 'cockpit';
    if (!needCockpitMirrors && !isReversing) {
      if (this.playerRig.infotainmentScreenMat.map !== this.textures.infotainmentScreenMap) {
        this.playerRig.infotainmentScreenMat.map = this.textures.infotainmentScreenMap;
        this.playerRig.infotainmentScreenMat.needsUpdate = true;
      }
      return;
    }

    const sinY = Math.sin(this.carYaw);
    const cosY = Math.cos(this.carYaw);

    // Position rear-looking camera cleanly behind trunk/rear glass (reversing lowers & tilts slightly down like a real backup cam!)
    const rearLocalZ = isReversing ? 2.38 : 2.25;
    const rearLocalY = isReversing ? 1.12 : 1.38;
    const lookBackDist = isReversing ? 18 : 42;
    const lookBackY = isReversing ? 0.55 : 1.18;

    this.mirrorCamera.position.set(
      this.carX + rearLocalZ * sinY,
      rearLocalY,
      this.carZ + rearLocalZ * cosY
    );
    _vecB.set(
      this.carX + (rearLocalZ + lookBackDist) * sinY,
      lookBackY,
      this.carZ + (rearLocalZ + lookBackDist) * cosY
    );
    this.mirrorCamera.lookAt(_vecB);

    const prevAutoShadow = this.renderer.shadowMap.autoUpdate;
    const prevPlayerVis = this.playerRig.root.visible;
    this.renderer.shadowMap.autoUpdate = false;
    this.playerRig.root.visible = false;

    // 1. Render main rearview / reverse backup camera target
    this.renderer.setRenderTarget(this.rearviewRT);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirrorCamera);

    // 2. Render left & right exterior wing mirrors when inside Cockpit
    if (needCockpitMirrors && this.leftWingRT && this.rightWingRT) {
      // Left exterior wing mirror
      const lx = -1.04;
      const lz = -0.50;
      this.wingMirrorCamera.position.set(
        this.carX + lx * cosY + lz * sinY,
        1.04,
        this.carZ - lx * sinY + lz * cosY
      );
      _vecB.set(
        this.carX + (lx - 4.8) * cosY + (lz + 26) * sinY,
        0.92,
        this.carZ - (lx - 4.8) * sinY + (lz + 26) * cosY
      );
      this.wingMirrorCamera.lookAt(_vecB);
      this.renderer.setRenderTarget(this.leftWingRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.wingMirrorCamera);

      // Right exterior wing mirror
      const rx = 1.04;
      this.wingMirrorCamera.position.set(
        this.carX + rx * cosY + lz * sinY,
        1.04,
        this.carZ - rx * sinY + lz * cosY
      );
      _vecB.set(
        this.carX + (rx + 4.8) * cosY + (lz + 26) * sinY,
        0.92,
        this.carZ - (rx + 4.8) * sinY + (lz + 26) * cosY
      );
      this.wingMirrorCamera.lookAt(_vecB);
      this.renderer.setRenderTarget(this.rightWingRT);
      this.renderer.clear();
      this.renderer.render(this.scene, this.wingMirrorCamera);
    }

    this.renderer.setRenderTarget(null);
    this.playerRig.root.visible = prevPlayerVis;
    this.renderer.shadowMap.autoUpdate = prevAutoShadow;

    // In cockpit mode, swap the center infotainment GPS display to live backup camera feed while reversing!
    const desiredInfoMap =
      needCockpitMirrors && isReversing ? this.rearviewRT.texture : this.textures.infotainmentScreenMap;
    if (this.playerRig.infotainmentScreenMat.map !== desiredInfoMap) {
      this.playerRig.infotainmentScreenMat.map = desiredInfoMap;
      this.playerRig.infotainmentScreenMat.needsUpdate = true;
    }
  }

  private renderReverseRearviewPip(): void {
    if (!this.renderer || this.cameraMode === 'cockpit' || !this.reverseCamActive) return;
    const size = this.renderer.getSize(_vec2);
    const fullW = size.x;
    const fullH = size.y;
    if (fullW < 240 || fullH < 200) return;

    // Top-center rear-view camera viewport matching the React HUD frame overlay!
    const pipW = Math.min(340, Math.round(fullW * 0.34));
    const pipH = Math.round(pipW * 0.38);
    const pipX = Math.round((fullW - pipW) * 0.5);
    const pipY = Math.max(12, fullH - pipH - 22);

    const prevAspect = this.mirrorCamera.aspect;
    this.mirrorCamera.aspect = pipW / pipH;
    this.mirrorCamera.updateProjectionMatrix();

    const prevAutoShadow = this.renderer.shadowMap.autoUpdate;
    const prevPlayerVis = this.playerRig.root.visible;
    const prevAutoClear = this.renderer.autoClear;
    this.renderer.shadowMap.autoUpdate = false;
    this.playerRig.root.visible = false;
    this.renderer.autoClear = false;

    this.renderer.setScissorTest(true);
    this.renderer.setScissor(pipX, pipY, pipW, pipH);
    this.renderer.setViewport(pipX, pipY, pipW, pipH);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.mirrorCamera);

    // Restore full viewport cleanly
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, fullW, fullH);
    this.renderer.autoClear = prevAutoClear;
    this.playerRig.root.visible = prevPlayerVis;
    this.renderer.shadowMap.autoUpdate = prevAutoShadow;
    this.mirrorCamera.aspect = prevAspect;
    this.mirrorCamera.updateProjectionMatrix();
  }

  private computeRpmRatio(kmh: number): number {
    if (kmh < 1) return 0.14;
    if (kmh < 22) return 0.25 + (kmh / 22) * 0.65;
    if (kmh < 44) return 0.30 + ((kmh - 22) / 22) * 0.62;
    if (kmh < 68) return 0.32 + ((kmh - 44) / 24) * 0.60;
    if (kmh < 92) return 0.35 + ((kmh - 68) / 24) * 0.58;
    return Math.min(1, 0.45 + ((kmh - 92) / 28) * 0.52);
  }

  private computeGear(speedMs: number): string {
    if (speedMs < -0.25) return 'R';
    const kmh = Math.abs(speedMs) * 3.6;
    if (kmh < 0.8) return 'N';
    if (kmh < 22) return 'D1';
    if (kmh < 44) return 'D2';
    if (kmh < 68) return 'D3';
    if (kmh < 92) return 'D4';
    return 'D5';
  }

  private emitHud(): void {
    const kmh = Math.abs(this.speedMs) * 3.6;
    const zone = this.getActiveZone(this.carZ);
    const activeRb = this.getActiveRoundabout(this.carX, this.carZ, 6);
    const nearRbForHud = this.getActiveRoundabout(this.carX, this.carZ, 26);
    const onMainCorridor = Math.abs(this.carX) <= this.roadWidth / 2 + 2.5;
    const onEastRing = Math.abs(this.carX - SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 2.5;
    const onWestRing = Math.abs(this.carX + SIDE_AVE_X) <= SIDE_AVE_WIDTH / 2 + 2.5;
    const onRingAvenue = onEastRing || onWestRing;
    const onSideArm = this.sideRoads.some(
      (sr) =>
        this.carX >= sr.minX - 1.0 &&
        this.carX <= sr.maxX + 1.0 &&
        Math.abs(this.carZ - sr.z) <= sr.halfWidth + 2.0
    );

    const roadContext: RoadContext = this.isCarOffRoad
      ? 'offroad'
      : activeRb
        ? 'roundabout'
        : onMainCorridor
          ? 'main'
          : onEastRing
            ? 'ring_east'
            : onWestRing
              ? 'ring_west'
              : onSideArm
                ? this.carX >= 0
                  ? 'side_east'
                  : 'side_west'
                : 'offroad';

    let upcomingSign: HudSnapshot['upcomingSign'] = null;
    if (roadContext === 'main' || roadContext === 'roundabout') {
      let bestSignDist = 145;
      for (const s of this.route.signs) {
        const dist = this.carZ - s.z;
        if (dist > -2 && dist < bestSignDist) {
          bestSignDist = dist;
          upcomingSign = {
            type: s.type,
            code: '',
            label: s.label,
            distanceM: Math.max(0, Math.round(dist)),
          };
        }
      }
    } else if (roadContext !== 'offroad') {
      // Show upcoming road signs along Side Avenues & Parallel Ring Boulevards in player's forward cone
      const fwdX = -Math.sin(this.carYaw);
      const fwdZ = -Math.cos(this.carYaw);
      let bestSideDist = 90;
      for (const s of this.sideSigns) {
        const rx = s.x - this.carX;
        const rz = s.z - this.carZ;
        const fwd = rx * fwdX + rz * fwdZ;
        const lat = Math.abs(rx * fwdZ - rz * fwdX);
        if (fwd > -2 && fwd < bestSideDist && lat < 11) {
          bestSideDist = fwd;
          upcomingSign = {
            type: s.type,
            code: '',
            label: s.label,
            distanceM: Math.max(0, Math.round(fwd)),
          };
        }
      }
    }

    let upcomingLight: HudSnapshot['upcomingLight'] = null;
    if (roadContext === 'main') {
      let bestLightDist = 135;
      for (const tl of this.trafficLights) {
        const dist = this.carZ - tl.z;
        if (dist > -1 && dist < bestLightDist) {
          bestLightDist = dist;
          upcomingLight = { state: tl.state, distanceM: Math.max(0, Math.round(dist)) };
        }
      }
    }

    let inStopZone = false;
    let stopHoldProgress = 0;
    if (roadContext === 'main') {
      for (const st of this.stops) {
        if (!st.evaluated && this.carZ <= st.z + 13.5 && this.carZ >= st.z - 1.2) {
          inStopZone = true;
          stopHoldProgress = THREE.MathUtils.clamp(st.stoppedDuration / 1.1, 0, 1);
        }
      }
    } else if (roadContext !== 'offroad') {
      for (const ss of this.sideStops) {
        if (ss.evaluated) continue;
        const perpDist = ss.axis === 'x' ? Math.abs(this.carZ - ss.z) : Math.abs(this.carX - ss.x);
        const signedAhead =
          ss.axis === 'x' ? (ss.x - this.carX) * ss.dir : (ss.z - this.carZ) * ss.dir;
        if (perpDist <= 4.6 && signedAhead <= 11.5 && signedAhead >= -1.2) {
          inStopZone = true;
          stopHoldProgress = THREE.MathUtils.clamp(ss.stoppedDuration / 1.0, 0, 1);
        }
      }
    }

    const inRoundaboutZone = Boolean(nearRbForHud && !nearRbForHud.evaluated && !this.isCarOffRoad);

    const finishZ = this.route.finishZoneZ;
    const inFinishZone = roadContext === 'main' && this.carZ <= finishZ + 38 && this.carZ >= finishZ - 12;

    const effectiveLimitKmh =
      roadContext === 'main' || roadContext === 'roundabout'
        ? zone.limitKmh
        : this.country.speeds.urbanDL;
    const displayZoneName =
      roadContext === 'offroad'
        ? 'Fora da Via (Relva) · A procurar estrada'
        : roadContext === 'main' || roadContext === 'roundabout'
          ? zone.zoneName
          : onRingAvenue
            ? this.carX > 0
              ? 'Avenida Paralela Este · Ligação à Via Principal'
              : 'Avenida Paralela Oeste · Ligação à Via Principal'
            : this.carX > 0
              ? 'Rua Lateral Este · Acesso à Avenida Paralela'
              : 'Rua Lateral Oeste · Acesso à Avenida Paralela';

    const mandatoryLightsActive =
      Boolean(zone.mandatoryLightsZone) ||
      (this.timeOfDay === 'dusk' && this.country.rules.dippedBeamsRequiredAtDusk);

    // Real-time live maneuver classification so Instrutor Carlos ALWAYS knows what the driver is doing RIGHT NOW
    const activePedestrianAhead =
      roadContext === 'main' &&
      this.crosswalks.some(
        (cw) =>
          cw.pedestrianActive &&
          !cw.pedestrianCrossed &&
          this.carZ - cw.z > -1.5 &&
          this.carZ - cw.z < 28
      );
    const activeManeuver: ActiveManeuver =
      roadContext === 'offroad'
        ? 'offroad'
        : this.activeParkingAssist &&
            this.activeParkingAssist.enabled &&
            !this.activeParkingAssist.completed &&
            this.activeParkingAssist.distanceToCenterM < 26
          ? 'parking'
          : Boolean(activeRb)
            ? 'roundabout'
            : inStopZone
              ? 'stop_line'
              : upcomingLight && upcomingLight.state !== 'green' && upcomingLight.distanceM <= 26
                ? 'red_light'
                : activePedestrianAhead
                  ? 'crosswalk_yield'
                  : roadContext === 'main' && this.carX < -0.35 && this.speedMs > 2.2
                    ? 'overtaking'
                    : Math.abs(this.steerInput) > 0.48 && kmh > 6
                      ? 'turning'
                      : 'cruising';

    const nearSlowVehicleAhead =
      roadContext === 'main' &&
      !zone.noOvertake &&
      !activeRb &&
      this.aiCars.some(
        (ai) =>
          ai.lane === 'same' &&
          this.carZ - ai.z > 6 &&
          this.carZ - ai.z < 30 &&
          Math.abs(ai.x - this.carX) < 2.2 &&
          ai.speedMs * 3.6 < effectiveLimitKmh * 0.72
      );

    let policeFine: PoliceFineTicket | null = null;
    let policeArrest: PoliceArrestState | null = null;

    if (this.policeSeq) {
      const seq = this.policeSeq;
      if (seq.kind === 'fine') {
        const fineStatusMap: Record<PoliceFineStage, string> = {
          intercept: 'Viatura policial a interromper a estrada e mandar encostar...',
          officer_approach: `${seq.officerName} dirige-se à janela · ${seq.trafficOfficerName} a parar o trânsito...`,
          writing_ticket: `${seq.officerName} a escrever e comunicar a multa segundo o Código da Estrada...`,
          ticket_shown: 'Auto de Contraordenação emitido — regularize para continuar.',
          officer_depart: 'Multa regularizada — agentes a regressar à viatura e estrada reaberta...',
        };
        policeFine = {
          id: seq.event.id,
          countryCode: this.country.code,
          countryName: this.country.name,
          officerBadge: seq.officerBadge,
          officerName: seq.officerName,
          trafficOfficerName: seq.trafficOfficerName,
          voiceLine: seq.voiceLine,
          roadBlocked: seq.fineStage !== 'officer_depart',
          ruleCode: seq.event.ruleCode,
          infractionTitle: seq.event.title,
          infractionDetail: seq.event.detail,
          severity: seq.event.severity,
          amountFormatted: seq.fineAmountFormatted,
          currencyCode: seq.currencyCode,
          legalArticle: seq.legalArticle,
          sanctionNote: seq.sanctionNote,
          pointsDeducted: Math.abs(seq.event.pointsDelta),
          stage: seq.fineStage,
          statusText: fineStatusMap[seq.fineStage],
          readyToDismiss: seq.fineStage === 'ticket_shown',
        };
      } else {
        const arrestStageLabels: Record<PoliceArrestStage, string> = {
          intercept: 'ESTRADA INTERROMPIDA · Interceção policial em curso!',
          officer_approach: `${seq.officerName} avança para o condutor · ${seq.trafficOfficerName} bloqueia o trânsito...`,
          open_door_pull_out: 'Agente abriu a porta do veículo e está a algemar o condutor!',
          escort_to_cruiser: 'Condutor algemado a ser conduzido para a viatura policial...',
          detain_inside: 'Condutor detido na viatura policial — a chamar reboque municipal...',
          tow_arrive: 'Reboque municipal em posição — a baixar prancha e engatar o veículo...',
          tow_depart: 'Veículo apreendido no reboque e viatura policial a levar o condutor preso!',
          game_over: 'CONDUTOR DETIDO E VEÍCULO REBOCADO · GAME OVER',
        };
        policeArrest = {
          id: seq.event.id,
          countryCode: this.country.code,
          countryName: this.country.name,
          officerBadge: seq.officerBadge,
          officerName: seq.officerName,
          trafficOfficerName: seq.trafficOfficerName,
          voiceLine: seq.voiceLine,
          roadBlocked: seq.arrestStage !== 'tow_depart' && seq.arrestStage !== 'game_over',
          towTruckActive:
            seq.arrestStage === 'tow_arrive' ||
            seq.arrestStage === 'tow_depart' ||
            seq.arrestStage === 'game_over',
          ruleCode: seq.event.ruleCode,
          infractionTitle: seq.event.title,
          infractionDetail: seq.event.detail,
          severity: seq.event.severity,
          fineFormatted: seq.fineAmountFormatted,
          legalArticle: seq.legalArticle,
          sanctionNote: seq.sanctionNote,
          stage: seq.arrestStage,
          stageLabel: arrestStageLabels[seq.arrestStage],
          wantedStars: seq.event.severity === 'very_grave' ? 3 : 2,
          isGameOver: seq.arrestStage === 'game_over',
        };
      }
    }

    const snapshot: HudSnapshot = {
      phase: this.phase,
      speedKmh: Math.round(kmh),
      rpmRatio: this.computeRpmRatio(kmh),
      gear: this.computeGear(this.speedMs),
      throttle: this.throttleLevel,
      brake: this.brakeLevel,
      steeringAngle: this.steerInput,
      carX: this.carX,
      carZ: this.carZ,
      carHeading: this.carYaw,
      activeManeuver,
      nearSlowVehicleAhead,
      distanceM: Math.max(0, Math.min(this.route.lengthM, Math.round(Math.abs(this.carZ + 6)))),
      totalLengthM: this.route.lengthM,
      score: this.score,
      activeSpeedLimit: effectiveLimitKmh,
      isSpeeding: !this.isCarOffRoad && kmh > effectiveLimitKmh + 6 && this.speedGraceTimer <= 0 && !activeRb,
      noOvertakeActive: roadContext === 'main' && zone.noOvertake,
      noHornActive: Boolean(zone.noHornZone) || (this.timeOfDay === 'dusk' && zone.isUrban && this.country.rules.hornForbiddenNightUrban),
      mandatoryLightsActive,
      headlightMode: this.headlightMode,
      hazardLights: this.hazardLights,
      zoneName: displayZoneName,
      roadContext,
      isOffRoad: this.isCarOffRoad,
      countryId: this.country.id,
      countryName: this.country.name,
      upcomingSign,
      upcomingLight,
      blinkerLeft: this.blinkerLeft,
      blinkerRight: this.blinkerRight,
      blinkerPulseOn: this.blinkerPulseOn,
      inStopZone,
      stopHoldProgress,
      inRoundaboutZone,
      inFinishZone,
      parkingAssist: this.activeParkingAssist,
      policeEnabled: this.policeModeEnabled,
      policeFine,
      policeArrest,
      cameraMode: this.cameraMode,
      elapsedSec: this.elapsedSec,
      counts: { ...this.counts },
      latestEvent: this.latestEventTimer > 0 ? this.latestEvent : null,
      events: this.events,
      passed: this.score >= this.country.rules.passScore && this.graveCollisions < 2,
      disqualifiedReason: this.disqualifiedReason,
      provisionalLicenseAtRisk: this.counts.grave > 0 || this.counts.veryGrave > 0,
      isReversing: this.reverseCamActive,
      postFineGraceActive: this.postFineRecoveryActive,
      lanesPerDirection: this.route.lanesPerDirection,
      sessionMode: this.sessionMode,
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.08);

    if (this.phase === 'driving') {
      if (this.policeSeq) {
        this.updatePoliceSequence(dt);
        this.updateBlinkers(dt);
        this.updateWorldActors(dt, this.elapsedSec + (this.policeSeq?.totalTimer ?? 0));
      } else {
        this.elapsedSec += dt;
        if (this.policeCooldown > 0) {
          this.policeCooldown = Math.max(0, this.policeCooldown - dt);
        }
        if (this.latestEventTimer > 0) {
          this.latestEventTimer -= dt;
        }
        this.updatePlayerPhysics(dt);
        this.updateBlinkers(dt);
        this.updateWorldActors(dt, this.elapsedSec);
        this.evaluateTrafficRules(dt);

        // Record 20 Hz replay telemetry keyframes during active driving
        this.replayRecordTimer += dt;
        if (this.replayRecordTimer >= 0.05) {
          this.replayRecordTimer = 0;
          this.captureReplayFrame(false);
        }
      }
    } else if (this.phase === 'replay') {
      this.updateReplayPlayback(dt, now * 0.001);
    } else if (this.phase === 'menu') {
      this.updateWorldActors(dt, now * 0.001);
    }

    this.updateCamera(dt);
    this.reverseCamActive =
      this.phase === 'driving' &&
      !this.policeSeq &&
      (this.speedMs < -0.25 || ((this.keys.down || this.touchControls.down) && this.speedMs <= 0.15));

    if (this.renderer) {
      this.renderCockpitMirrors(this.reverseCamActive);
      this.renderer.render(this.scene, this.camera);
      if (this.reverseCamActive && this.cameraMode !== 'cockpit') {
        this.renderReverseRearviewPip();
      }
    } else if (this.fallbackRenderer) {
      this.fallbackRenderer.render({
        camera: this.camera,
        cameraMode: this.cameraMode,
        timeOfDay: this.timeOfDay,
        route: this.route,
        country: this.country,
        sideRoads: this.sideRoads,
        trafficLights: this.trafficLights,
        crosswalks: this.crosswalks,
        cones: this.cones,
        aiCars: this.aiCars.map((ai) => ({
          variant: ai.variant,
          x: ai.x,
          z: ai.z,
          headingY: ai.headingY,
          width: ai.rig.width,
          length: ai.rig.length,
          braking: ai.rig.brakeLightMat.emissiveIntensity > 1.2,
        })),
        player: {
          x: this.carX,
          z: this.carZ,
          yaw: this.carYaw,
          steerInput: this.steerInput,
          braking: this.brakeLevel > 0.05 || this.keys.handbrake,
          blinkerLeft: this.blinkerLeft,
          blinkerRight: this.blinkerRight,
          hazardLights: this.hazardLights,
          blinkerPulseOn: this.blinkerPulseOn,
          headlightsOn: this.headlightMode !== 'off',
        },
        parkingAssist: this.activeParkingAssist,
      });
    }

    // Project the car's roof center anchor to 2D screen coordinates for the elevated instructor avatar + dashed tether
    if (this.callbacks.onCarScreenAnchor && (this.phase === 'driving' || this.phase === 'paused')) {
      if (this.cameraMode === 'chase') {
        const sinY = Math.sin(this.carYaw);
        const cosY = Math.cos(this.carYaw);
        // Exact car roofline center so the vertical dashed line attaches right onto the roof
        _vecA.set(this.carX + sinY * 0.25, 1.54, this.carZ + cosY * 0.25);
        _vecA.project(this.camera);
        const rawXPct = (_vecA.x * 0.5 + 0.5) * 100;
        const rawYPct = (-_vecA.y * 0.5 + 0.5) * 100;
        this.callbacks.onCarScreenAnchor({
          xPct: THREE.MathUtils.clamp(rawXPct, 14, 86),
          yPct: THREE.MathUtils.clamp(rawYPct, 52, 78),
          mode: 'chase',
        });
      } else {
        this.callbacks.onCarScreenAnchor({
          xPct: 92,
          yPct: 12,
          mode: this.cameraMode,
        });
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.renderer && this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (!this.renderer) {
      this.frameId = requestAnimationFrame(cb);
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    } else if (this.fallbackRenderer) {
      this.fallbackRenderer.setSize(w, h);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;

    // Dedicated Replay keyboard shortcuts
    if (this.phase === 'replay') {
      if (['ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      if (code === 'Space') this.toggleReplayPlaying();
      if (code === 'ArrowLeft') this.seekReplay(this.replayTimeSec - 3);
      if (code === 'ArrowRight') this.seekReplay(this.replayTimeSec + 3);
      if (code === 'KeyC') this.cycleReplayCameraPreset();
      if (code === 'Escape') this.exitReplay('return');
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.phase === 'driving') e.preventDefault();
    }

    if (code === 'KeyW' || code === 'ArrowUp') this.keys.up = true;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.down = true;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = true;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = true;
    if (code === 'Space') this.keys.handbrake = true;

    if (e.repeat) return;

    if (code === 'KeyQ' && this.phase === 'driving') this.toggleLeftBlinker();
    if (code === 'KeyE' && this.phase === 'driving') this.toggleRightBlinker();
    if (code === 'KeyL' && this.phase === 'driving') this.cycleHeadlights();
    if (code === 'KeyX' && this.phase === 'driving') this.toggleHazardLights();
    if (code === 'KeyC' && this.phase === 'driving') this.cycleCameraMode();
    if (code === 'KeyP' || code === 'Escape') {
      if (this.phase === 'driving' || this.phase === 'paused') this.togglePause();
    }
    if ((code === 'KeyB' || code === 'KeyH') && this.phase === 'driving') {
      this.triggerHorn(true);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.keys.up = false;
    if (code === 'KeyS' || code === 'ArrowDown') this.keys.down = false;
    if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = false;
    if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = false;
    if (code === 'Space') this.keys.handbrake = false;
    if (code === 'KeyB' || code === 'KeyH') this.triggerHorn(false);
  };

  private handleBlur = () => {
    this.clearActiveInputs();
    this.triggerHorn(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    const canvas = this.activeCanvas;
    if (this.renderer) {
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.stopPoliceVoice();
    this.clearReplayVisuals();
    this.parkingAssistant.dispose();
    this.audio.dispose();
    this.textures.dispose();
    this.rearviewRT?.dispose();
    this.leftWingRT?.dispose();
    this.rightWingRT?.dispose();
    this.renderer?.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
