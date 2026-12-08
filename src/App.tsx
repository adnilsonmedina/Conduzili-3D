import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  CloudLightning,
  CloudRain,
  Compass,
  Crosshair,
  Droplets,
  Film,
  Gamepad2,
  Globe,
  GraduationCap,
  Lightbulb,
  Map as MapIcon,
  Megaphone,
  Moon,
  Move,
  Navigation,
  ParkingSquare,
  Pause,
  Play,
  Power,
  RotateCcw,
  Shield,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Sunset,
  Swords,
  Trophy,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ChallengeHubModal } from './components/ChallengeHubModal';
import { CountryFlagBadge, CountryRulesModal } from './components/CountryRulesModal';
import { DuelComparisonModal } from './components/DuelComparisonModal';
import { ExamReportModal } from './components/ExamReportModal';
import {
  InstructorAvatarCard,
  type InstructorTranscriptEntry,
} from './components/InstructorAvatarCard';
import { LeaderboardRewardsModal } from './components/LeaderboardRewardsModal';
import { ParkingAssistantHud } from './components/ParkingAssistantHud';
import { PoliceOverlay } from './components/PoliceOverlay';
import { ReplayHudOverlay } from './components/ReplayHudOverlay';
import { SignGuideModal } from './components/SignGuideModal';
import { TeacherLessonModal } from './components/TeacherLessonModal';
import { TrafficSignIcon } from './components/TrafficSignIcon';
import { VisualDrivingControls } from './components/VisualDrivingControls';
import {
  awardRunRewards,
  buildDuelRunSummary,
  evaluateLocalDuelWinner,
  getDriverRankInfo,
  loadDriverProfile,
  submitChallengeAttempt,
  submitLeaderboardScore,
  unlockTop10BadgeIfNeeded,
  type ActiveDuelSession,
  type DriverProfile,
  type RunRewardOutcome,
  type StudentChallenge,
} from './game/competition';
import {
  getDefaultCountryById,
  loadActiveCountryId,
  loadCountries,
  saveActiveCountryId,
  saveCountries,
  speedToSignType,
} from './game/countries';
import {
  buildLiveDecisionCoaching,
  requestIncidentReview,
  requestLiveDrivingDecision,
} from './game/decisionClient';
import { DrivingInstructor, type InstructorMessage } from './game/instructor';
import { buildRouteForCountry } from './game/routes';
import {
  buildTeacherLessonRoute,
  createDefaultTeacherLesson,
  type TeacherLessonConfig,
} from './game/teacherBuilder';
import {
  computeMirrorHudRects,
  computeReversePipRect,
  TrafficWorldEngine,
} from './game/TrafficWorldEngine';
import {
  detectMobileDevice,
  emitToFlutter,
  parseFlutterLaunchParams,
  serializeExamResultForFlutter,
  triggerHaptic,
  type FlutterInitConfig,
  type MobileSteeringStyle,
} from './game/flutterBridge';
import type {
  CameraMode,
  CountryCodeConfig,
  DrivingSessionMode,
  HeadlightMode,
  HudSnapshot,
  ReplayCameraPreset,
  ReplaySnapshot,
  RouteId,
  TimeOfDay,
  TransmissionMode,
  WeatherMode,
  WiperMode,
} from './game/types';

const INSTRUCTOR_PREVIEW_IMG =
  '/src/assets/images/driving_instructor_avatar_1795772401379.jpg';

const MODE_ICONS: Record<DrivingSessionMode, string> = {
  exam: '/src/assets/images/icon_mode_exam_1796300917670.jpg',
  guided: '/src/assets/images/icon_mode_guided_1796300917284.jpg',
};

const TOOL_ICONS = {
  teacher: '/src/assets/images/icon_mode_teacher_1796391799247.jpg',
  challenge: '/src/assets/images/icon_mode_challenge_1796391799515.jpg',
  ranking: '/src/assets/images/icon_hub_ranking_1796391800012.jpg',
};

const ROUTE_ICONS: Partial<Record<RouteId, string>> = {
  full_exam: '/src/assets/images/icon_route_exam_1796300919589.jpg',
  urban_practice: '/src/assets/images/icon_route_urban_1796300920017.jpg',
  boulevard_multilane: '/src/assets/images/icon_route_boulevard_1796300920934.jpg',
  highway_multilane: '/src/assets/images/icon_route_highway_1796300922118.jpg',
};

const ROUTE_SHORT_NAMES: Partial<Record<RouteId, string>> = {
  full_exam: 'Exame Completo',
  urban_practice: 'Treino Urbano',
  boulevard_multilane: 'Avenida Multi-Vias',
  highway_multilane: 'Via Rápida',
  open_city: 'Cidade Aberta 3.2km',
  teacher_custom: 'Aula do Professor',
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  speedKmh: 0,
  rpm: 850,
  rpmRatio: 0.14,
  gear: 'N',
  transmissionMode: 'automatic',
  clutchLevel: 0,
  engineStalled: false,
  shiftHint: null,
  weatherMode: 'clear',
  wiperMode: 'off',
  wetness: 0,
  gripFactor: 1,
  tireSlip: 0,
  throttle: 0,
  brake: 0,
  steeringAngle: 0,
  carX: 2.35,
  carZ: -6,
  carHeading: 0,
  activeManeuver: 'cruising',
  nearSlowVehicleAhead: false,
  distanceM: 0,
  totalLengthM: 1200,
  score: 100,
  activeSpeedLimit: 50,
  isSpeeding: false,
  noOvertakeActive: false,
  noHornActive: false,
  mandatoryLightsActive: false,
  zoneName: 'Avenida Principal · Praia',
  roadContext: 'main',
  isOffRoad: false,
  countryId: 'cv',
  countryName: 'Cabo Verde',
  upcomingSign: null,
  upcomingLight: null,
  blinkerLeft: false,
  blinkerRight: false,
  hazardLights: false,
  blinkerPulseOn: false,
  headlightMode: 'off',
  inStopZone: false,
  stopHoldProgress: 0,
  inRoundaboutZone: false,
  inFinishZone: false,
  parkingAssist: null,
  policeEnabled: true,
  policeFine: null,
  policeArrest: null,
  cameraMode: 'chase',
  pauseFreeCamera: false,
  freeCamMode: 'rotate',
  mirrorHudMode: 'off',
  blindSpotLeft: false,
  blindSpotRight: false,
  elapsedSec: 0,
  counts: { compliant: 0, minor: 0, medium: 0, grave: 0, veryGrave: 0 },
  provisionalLicenseAtRisk: false,
  latestEvent: null,
  events: [],
  passed: true,
  disqualifiedReason: null,
  isReversing: false,
  postFineGraceActive: false,
  lanesPerDirection: 1,
  sessionMode: 'exam',
};

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Atrás',
  aerial: 'Aérea',
  orbit: '360°',
  cockpit: 'Interior',
  hood: 'Capô',
};

const HEADLIGHT_LABELS: Record<HeadlightMode, string> = {
  off: 'Off',
  dipped: 'Médios',
  high: 'Máximos',
};

const WEATHER_LABELS: Record<WeatherMode, string> = {
  clear: 'Limpo',
  rain: 'Chuva',
  storm: 'Tempestade',
};

const WIPER_LABELS: Record<WiperMode, string> = {
  off: 'Off',
  slow: 'Lento',
  fast: 'Rápido',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TrafficWorldEngine | null>(null);
  const instructorRef = useRef<DrivingInstructor | null>(null);

  const [countries, setCountries] = useState<CountryCodeConfig[]>(() => loadCountries());
  const [activeCountryId, setActiveCountryId] = useState<string>(() => loadActiveCountryId());
  const [countryModalTab, setCountryModalTab] = useState<'select' | 'submit' | 'reference' | null>(
    null,
  );

  const [initialFlutterCfg] = useState<FlutterInitConfig>(() => parseFlutterLaunchParams());
  const [flutterEmbedded, setFlutterEmbedded] = useState<boolean>(() => Boolean(initialFlutterCfg.embedded));
  const [flutterStudentId, setFlutterStudentId] = useState<string | undefined>(
    () => initialFlutterCfg.studentId,
  );
  const [flutterStudentName, setFlutterStudentName] = useState<string | undefined>(
    () => initialFlutterCfg.studentName,
  );
  const [steeringStyle, setSteeringStyle] = useState<MobileSteeringStyle>(() =>
    initialFlutterCfg.steeringStyle ?? 'buttons',
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [dismissedPortraitHint, setDismissedPortraitHint] = useState(false);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 && window.innerHeight > window.innerWidth : false,
  );
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 720 },
  );
  const lastFlutterTelemetryAtRef = useRef<number>(0);
  const lastFlutterEventIdRef = useRef<string | null>(null);
  const flutterAutoStartedRef = useRef<boolean>(false);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedRoute, setSelectedRoute] = useState<RouteId>(
    () => initialFlutterCfg.routeId ?? 'full_exam',
  );
  const [sessionMode, setSessionMode] = useState<DrivingSessionMode>(
    () => initialFlutterCfg.sessionMode ?? 'exam',
  );
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(
    () => initialFlutterCfg.timeOfDay ?? 'golden',
  );
  const [weatherMode, setWeatherMode] = useState<WeatherMode>(
    () => initialFlutterCfg.weatherMode ?? 'clear',
  );
  const [transmissionMode, setTransmissionMode] = useState<TransmissionMode>(
    () => initialFlutterCfg.transmissionMode ?? 'automatic',
  );
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showVisualControls, setShowVisualControls] = useState(true);
  const [parkingAssistEnabled, setParkingAssistEnabled] = useState(true);
  const [policeModeEnabled, setPoliceModeEnabled] = useState(true);
  const [showSignGuide, setShowSignGuide] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [failedMenuIcons, setFailedMenuIcons] = useState<Record<string, boolean>>({});

  // Teacher Practical Lesson Builder state
  const [teacherLesson, setTeacherLesson] = useState<TeacherLessonConfig>(() =>
    createDefaultTeacherLesson(),
  );
  const [teacherLessonActive, setTeacherLessonActive] = useState(false);
  const [teacherToolbarOpen, setTeacherToolbarOpen] = useState(true);
  const [activeTeacherStationIdx, setActiveTeacherStationIdx] = useState<number | null>(null);
  const [showTeacherModal, setShowTeacherModal] = useState(false);

  // 1v1 Duel / Student Challenge / Top 10 & Rewards state
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [leaderboardModalTab, setLeaderboardModalTab] = useState<'leaderboard' | 'rewards' | null>(
    null,
  );
  const [driverProfile, setDriverProfile] = useState<DriverProfile>(() => loadDriverProfile());
  const [lastRunReward, setLastRunReward] = useState<RunRewardOutcome | null>(null);
  const [activeDuel, setActiveDuel] = useState<ActiveDuelSession | null>(null);
  const [duelTop10State, setDuelTop10State] = useState<{
    saved: boolean;
    saving: boolean;
    rank: number | null;
  }>({ saved: false, saving: false, rank: null });
  const prevHudPhaseRef = useRef<HudSnapshot['phase']>('menu');

  const [replaySnap, setReplaySnap] = useState<ReplaySnapshot>({
    active: false,
    playing: false,
    currentTimeSec: 0,
    durationSec: 0,
    playbackRate: 1,
    cameraPreset: 'chase',
    focusedErrorId: null,
    reachedEventId: null,
    reachedEventSeq: 0,
    autoPauseOnErrors: true,
    speedKmh: 0,
    activeSpeedLimit: 50,
    blinkerLeft: false,
    blinkerRight: false,
    hazardLights: false,
    headlightMode: 'off',
    braking: false,
    zoneName: '',
    hasFrames: false,
    frameCount: 0,
  });
  const [replayReturnLabel, setReplayReturnLabel] = useState('Voltar ao Relatório');

  // Driving Instructor Avatar state
  const [instructorEnabled, setInstructorEnabled] = useState(true);
  const [instructorVoice, setInstructorVoice] = useState(true);
  const [instructorSpeaking, setInstructorSpeaking] = useState(false);
  const [instructorVoiceError, setInstructorVoiceError] = useState<string | null>(null);
  const [instructorMsg, setInstructorMsg] = useState<InstructorMessage | null>(null);
  const [instructorHistory, setInstructorHistory] = useState<InstructorTranscriptEntry[]>([]);
  const [defensiveRating, setDefensiveRating] = useState<{
    label: string;
    normalized: number;
  } | null>(null);

  // Real-time System-1 Decision Engine (Laya / Gemini Decisions) throttling & abort refs
  const latestHudRef = useRef<HudSnapshot>(INITIAL_HUD);
  const liveDecisionInFlightRef = useRef<boolean>(false);
  const lastLiveDecisionAtRef = useRef<number>(0);
  const decisionCooldownUntilRef = useRef<number>(0);
  const lastReviewedEventIdRef = useRef<string | null>(null);
  const liveDecisionAbortRef = useRef<AbortController | null>(null);
  const layaFallbackUntilRef = useRef<number>(0);

  const activeCountry = useMemo(
    () => countries.find((c) => c.id === activeCountryId) ?? countries[0],
    [countries, activeCountryId],
  );

  const routeChoices = useMemo(
    () => [
      buildRouteForCountry('full_exam', activeCountry),
      buildRouteForCountry('urban_practice', activeCountry),
      buildRouteForCountry('boulevard_multilane', activeCountry),
      buildRouteForCountry('highway_multilane', activeCountry),
      buildRouteForCountry('open_city', activeCountry),
    ],
    [activeCountry],
  );

  const builtTeacherData = useMemo(
    () => buildTeacherLessonRoute(teacherLesson, activeCountry),
    [teacherLesson, activeCountry],
  );

  const activeRoute = useMemo(
    () =>
      selectedRoute === 'teacher_custom'
        ? builtTeacherData.route
        : routeChoices.find((r) => r.id === selectedRoute) ?? routeChoices[0],
    [routeChoices, selectedRoute, builtTeacherData],
  );

  const activeCountryRef = useRef<CountryCodeConfig>(activeCountry);
  const activeRouteRef = useRef(activeRoute);
  const instructorEnabledRef = useRef<boolean>(true);
  const teacherLessonActiveRef = useRef<boolean>(false);

  activeCountryRef.current = activeCountry;
  activeRouteRef.current = activeRoute;
  instructorEnabledRef.current = instructorEnabled;
  teacherLessonActiveRef.current = teacherLessonActive;

  // Mount Three.js engine & instructor coach once in isolated container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const coach = new DrivingInstructor(
      (speaking) => {
        setInstructorSpeaking(speaking);
      },
      (err) => {
        setInstructorVoiceError(err);
      },
    );
    instructorRef.current = coach;

    try {
      const pushInstructorMessage = (nextMsg: InstructorMessage, spokenAtSec: number) => {
        setInstructorMsg((prev) =>
          prev?.id === nextMsg.id &&
          prev?.actionHint === nextMsg.actionHint &&
          prev?.text === nextMsg.text
            ? prev
            : nextMsg,
        );
        setInstructorHistory((prev) => {
          if (prev[0]?.id === nextMsg.id) {
            if (prev[0].actionHint === nextMsg.actionHint && prev[0].text === nextMsg.text) {
              return prev;
            }
            const updated = [...prev];
            updated[0] = {
              ...prev[0],
              actionHint: nextMsg.actionHint,
              text: nextMsg.text,
            };
            return updated;
          }
          return [{ ...nextMsg, spokenAtSec }, ...prev];
        });
      };

      const engine = new TrafficWorldEngine(mountEl, {
        onHudUpdate: (snapshot) => {
          latestHudRef.current = snapshot;
          setHud(snapshot);
          const policeActive = Boolean(snapshot.policeArrest || snapshot.policeFine);
          if (snapshot.phase === 'driving' && instructorEnabledRef.current && !policeActive) {
            const nextMsg = coach.evaluate(
              snapshot,
              activeRouteRef.current,
              activeCountryRef.current,
            );
            if (nextMsg) {
              pushInstructorMessage(nextMsg, snapshot.elapsedSec);
            }
          } else if ((snapshot.phase !== 'driving' && snapshot.phase !== 'replay') || policeActive) {
            coach.stopSpeech();
          }

          // Real-Time System-1 Decision Triage & Incident Review (Laya / Gemini Decisions)
          if (snapshot.phase === 'driving' && !policeActive && snapshot.distanceM > 12) {
            const now = Date.now();
            const latestEvt = snapshot.latestEvent;
            const shouldReviewIncident =
              Boolean(latestEvt) &&
              latestEvt!.id !== lastReviewedEventIdRef.current &&
              (latestEvt!.severity === 'grave' ||
                latestEvt!.severity === 'very_grave' ||
                latestEvt!.title === 'Colisão sem culpa do condutor');

            if (
              shouldReviewIncident &&
              latestEvt &&
              !liveDecisionInFlightRef.current &&
              now >= decisionCooldownUntilRef.current
            ) {
              lastReviewedEventIdRef.current = latestEvt.id;
              liveDecisionInFlightRef.current = true;
              const controller = new AbortController();
              liveDecisionAbortRef.current = controller;

              requestIncidentReview(latestEvt, snapshot, activeCountryRef.current, controller.signal)
                .then((review) => {
                  if (controller.signal.aborted) return;
                  if (latestHudRef.current.phase !== 'driving') return;
                  if (!review.driverCulpable.yes && instructorEnabledRef.current) {
                    const msg = coach.deliverDecisionCoaching(
                      'Fica tranquilo: a avaliação confirma que não tiveste culpa nesta ocorrência e não há penalização no teu exame. Mantém a condução defensiva.',
                      'Ocorrência sem culpa do condutor',
                      'guide',
                      undefined,
                      false,
                    );
                    if (msg) pushInstructorMessage(msg, latestHudRef.current.elapsedSec);
                  }
                })
                .catch(() => {
                  if (!controller.signal.aborted) {
                    decisionCooldownUntilRef.current = Date.now() + 45_000;
                  }
                })
                .finally(() => {
                  if (liveDecisionAbortRef.current === controller) {
                    liveDecisionAbortRef.current = null;
                  }
                  liveDecisionInFlightRef.current = false;
                });
            } else {
              const elevatedRisk =
                snapshot.isSpeeding ||
                snapshot.isOffRoad ||
                (snapshot.mandatoryLightsActive && snapshot.headlightMode === 'off');
              const minIntervalMs = elevatedRisk ? 5000 : 9500;

              if (
                !liveDecisionInFlightRef.current &&
                now >= decisionCooldownUntilRef.current &&
                now - lastLiveDecisionAtRef.current >= minIntervalMs
              ) {
                lastLiveDecisionAtRef.current = now;
                liveDecisionInFlightRef.current = true;
                const controller = new AbortController();
                liveDecisionAbortRef.current = controller;

                const applyLiveDecision = (
                  decision: Awaited<ReturnType<typeof requestLiveDrivingDecision>>,
                ) => {
                  if (controller.signal.aborted) return;
                  if (latestHudRef.current.phase !== 'driving') return;
                  setDefensiveRating({
                    label: decision.defensiveScore.topLabel,
                    normalized: decision.defensiveScore.normalized,
                  });
                  if (instructorEnabledRef.current) {
                    const coaching = buildLiveDecisionCoaching(decision, latestHudRef.current);
                    if (coaching) {
                      const msg = coach.deliverDecisionCoaching(
                        coaching.text,
                        coaching.actionHint,
                        coaching.mood,
                        coaching.signType,
                        coaching.urgent,
                      );
                      if (msg) {
                        pushInstructorMessage(msg, latestHudRef.current.elapsedSec);
                      }
                    }
                  }
                };

                const preferGeminiNow = now < layaFallbackUntilRef.current;
                const requestWithFallback = async () => {
                  if (preferGeminiNow) {
                    return requestLiveDrivingDecision(
                      snapshot,
                      activeCountryRef.current,
                      controller.signal,
                      { preferredBackend: 'gemini-decision-1', timeoutMs: 15_000 },
                    );
                  }
                  try {
                    return await requestLiveDrivingDecision(
                      snapshot,
                      activeCountryRef.current,
                      controller.signal,
                      { preferredBackend: 'auto', timeoutMs: 15_000 },
                    );
                  } catch (primaryErr) {
                    if (controller.signal.aborted) throw primaryErr;
                    // Laya failed (status != 200) or exceeded 15s timeout -> switch immediately to gemini-decision-1
                    layaFallbackUntilRef.current = Date.now() + 90_000;
                    return requestLiveDrivingDecision(
                      latestHudRef.current,
                      activeCountryRef.current,
                      controller.signal,
                      { preferredBackend: 'gemini-decision-1', timeoutMs: 15_000 },
                    );
                  }
                };

                requestWithFallback()
                  .then((decision) => {
                    applyLiveDecision(decision);
                  })
                  .catch(() => {
                    if (!controller.signal.aborted) {
                      decisionCooldownUntilRef.current = Date.now() + 30_000;
                    }
                  })
                  .finally(() => {
                    if (liveDecisionAbortRef.current === controller) {
                      liveDecisionAbortRef.current = null;
                    }
                    liveDecisionInFlightRef.current = false;
                  });
              }
            }
          }
        },
        onCarScreenAnchor: () => {
          // Desktop instructor is docked cleanly in the Co-Pilot HUD corner to keep the road 100% unobstructed.
        },
        onReplayUpdate: (snapshot) => {
          setReplaySnap(snapshot);
        },
      });
      engine.setCountryConfig(activeCountryRef.current);
      engine.setInstructorSeated(instructorEnabledRef.current);
      engine.applyTimeOfDay(timeOfDay);
      engine.setWeatherMode(weatherMode);
      engine.setTransmissionMode(transmissionMode);
      engineRef.current = engine;

      // Notify Flutter host (if embedded in WebView) that the 3D WebGL engine is live
      emitToFlutter(
        'simulator_ready',
        {
          isMobile: detectMobileDevice(),
          routeId: selectedRoute,
          countryId: activeCountryRef.current.id,
          transmissionMode,
          weatherMode,
        },
        initialFlutterCfg.studentId,
      );

      // Optional auto-start when Flutter passes ?embedded=flutter&autoStart=1
      if (initialFlutterCfg.autoStart && !flutterAutoStartedRef.current) {
        flutterAutoStartedRef.current = true;
        engine.setSessionMode(sessionMode);
        engine.startDriving(selectedRoute);
      }

      return () => {
        liveDecisionAbortRef.current?.abort();
        liveDecisionAbortRef.current = null;
        liveDecisionInFlightRef.current = false;
        coach.dispose();
        engine.dispose();
        engineRef.current = null;
        instructorRef.current = null;
      };
    } catch {
      setWebglError('Não foi possível inicializar o motor 3D WebGL neste navegador.');
    }
  }, []);

  // Track narrow portrait mobile orientation to offer a non-intrusive landscape tip
  useEffect(() => {
    const syncOrientation = () => {
      setIsNarrowPortrait(window.innerWidth < 640 && window.innerHeight > window.innerWidth);
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  // Expose bidirectional Flutter -> JS bridge (`window.ViaRealSim`) for future Flutter WebView host
  useEffect(() => {
    window.ViaRealSim = {
      initFromFlutter: (cfg: FlutterInitConfig) => {
        if (typeof cfg.embedded === 'boolean') setFlutterEmbedded(cfg.embedded);
        if (cfg.studentId) setFlutterStudentId(cfg.studentId);
        if (cfg.studentName) setFlutterStudentName(cfg.studentName);
        if (cfg.steeringStyle) setSteeringStyle(cfg.steeringStyle);
        if (typeof cfg.instructorEnabled === 'boolean') {
          handleToggleInstructor(cfg.instructorEnabled);
        }
        if (typeof cfg.policeModeEnabled === 'boolean') {
          setPoliceModeEnabled(cfg.policeModeEnabled);
          engineRef.current?.setPoliceModeEnabled(cfg.policeModeEnabled);
        }
        if (cfg.countryConfigOverride) {
          handleSaveCountry(cfg.countryConfigOverride, true);
        } else if (cfg.countryId) {
          const found = countries.find((c) => c.id === cfg.countryId);
          if (found) {
            setActiveCountryId(found.id);
            saveActiveCountryId(found.id);
            applyCountryToEngine(found);
          }
        }
        if (cfg.timeOfDay) handleSelectTime(cfg.timeOfDay);
        if (cfg.weatherMode) handleSelectWeather(cfg.weatherMode);
        if (cfg.transmissionMode) handleSelectTransmission(cfg.transmissionMode);
        if (cfg.sessionMode) handleSelectSessionMode(cfg.sessionMode);
        const targetRoute = cfg.routeId ?? selectedRoute;
        if (cfg.routeId) handleSelectRoute(cfg.routeId);
        if (cfg.autoStart) {
          prepareCoachAndEngineForStart(cfg.sessionMode);
          engineRef.current?.startDriving(targetRoute);
          emitToFlutter(
            'session_started',
            {
              routeId: targetRoute,
              countryId: cfg.countryId ?? activeCountryRef.current.id,
              sessionMode: cfg.sessionMode ?? sessionMode,
              weatherMode: cfg.weatherMode ?? weatherMode,
              transmissionMode: cfg.transmissionMode ?? transmissionMode,
            },
            cfg.studentId ?? flutterStudentId,
          );
        }
      },
      startSession: (opts) => {
        const nextRoute = opts?.routeId ?? selectedRoute;
        if (opts?.weatherMode) handleSelectWeather(opts.weatherMode);
        if (opts?.transmissionMode) handleSelectTransmission(opts.transmissionMode);
        if (opts?.sessionMode) handleSelectSessionMode(opts.sessionMode);
        if (opts?.routeId) setSelectedRoute(opts.routeId);
        prepareCoachAndEngineForStart(opts?.sessionMode);
        engineRef.current?.startDriving(nextRoute);
      },
      pause: () => {
        if (latestHudRef.current.phase === 'driving') engineRef.current?.togglePause();
      },
      resume: () => {
        if (latestHudRef.current.phase === 'paused') engineRef.current?.togglePause();
      },
      restart: () => handleStart(),
      setWeather: (mode) => handleSelectWeather(mode),
      setTransmission: (mode) => handleSelectTransmission(mode),
      setCamera: (mode) => engineRef.current?.setCameraMode(mode),
      setSteeringStyle: (style) => setSteeringStyle(style),
      getSnapshot: () => latestHudRef.current,
    };
    return () => {
      delete window.ViaRealSim;
    };
  });

  // Stream lightweight rule events + throttled telemetry to Flutter host when driving
  useEffect(() => {
    if (hud.phase !== 'driving') return;
    if (hud.latestEvent && hud.latestEvent.id !== lastFlutterEventIdRef.current) {
      lastFlutterEventIdRef.current = hud.latestEvent.id;
      if (hud.latestEvent.pointsDelta < 0) {
        triggerHaptic([24, 30, 24]);
      }
      emitToFlutter(
        'rule_event',
        {
          id: hud.latestEvent.id,
          ruleCode: hud.latestEvent.ruleCode,
          title: hud.latestEvent.title,
          detail: hud.latestEvent.detail,
          severity: hud.latestEvent.severity,
          pointsDelta: hud.latestEvent.pointsDelta,
          scoreAfter: hud.score,
        },
        flutterStudentId,
      );
    }

    const now = performance.now();
    if (now - lastFlutterTelemetryAtRef.current >= 280) {
      lastFlutterTelemetryAtRef.current = now;
      emitToFlutter(
        'hud_telemetry',
        {
          speedKmh: hud.speedKmh,
          activeSpeedLimit: hud.activeSpeedLimit,
          score: hud.score,
          gear: hud.gear,
          rpm: hud.rpm,
          progressPct: Math.min(100, Math.round((hud.distanceM / Math.max(1, hud.totalLengthM)) * 100)),
          weatherMode: hud.weatherMode,
          transmissionMode: hud.transmissionMode,
        },
        flutterStudentId,
      );
    }
  }, [hud, flutterStudentId]);

  const resetDecisionSession = () => {
    liveDecisionAbortRef.current?.abort();
    liveDecisionAbortRef.current = null;
    liveDecisionInFlightRef.current = false;
    lastLiveDecisionAtRef.current = 0;
    lastReviewedEventIdRef.current = null;
    layaFallbackUntilRef.current = 0;
    setDefensiveRating(null);
  };

  const applyCountryToEngine = (country: CountryCodeConfig) => {
    activeCountryRef.current = country;
    const nextRoute =
      selectedRoute === 'teacher_custom'
        ? buildTeacherLessonRoute(teacherLesson, country).route
        : buildRouteForCountry(selectedRoute, country);
    activeRouteRef.current = nextRoute;
    resetDecisionSession();
    instructorRef.current?.reset();
    setInstructorMsg(null);
    setInstructorHistory([]);
    engineRef.current?.setCountryConfig(country);
    if (selectedRoute === 'teacher_custom') {
      engineRef.current?.loadCustomRoute(nextRoute);
    }
  };

  const handleSelectCountry = (countryId: string) => {
    const target = countries.find((c) => c.id === countryId);
    if (!target) return;
    setActiveCountryId(countryId);
    saveActiveCountryId(countryId);
    applyCountryToEngine(target);
  };

  const handleSaveCountry = (saved: CountryCodeConfig, activateImmediately: boolean) => {
    setCountries((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
      saveCountries(next);
      return next;
    });
    if (activateImmediately || saved.id === activeCountryId) {
      setActiveCountryId(saved.id);
      saveActiveCountryId(saved.id);
      applyCountryToEngine(saved);
    }
  };

  const handleDeleteCountry = (countryId: string) => {
    setCountries((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((c) => c.id !== countryId);
      saveCountries(next);
      if (activeCountryId === countryId) {
        const fallback = next.find((c) => c.id === 'cv') ?? next[0];
        if (fallback) {
          setActiveCountryId(fallback.id);
          saveActiveCountryId(fallback.id);
          applyCountryToEngine(fallback);
        }
      }
      return next;
    });
  };

  const handleResetCountry = (countryId: string) => {
    const original = getDefaultCountryById(countryId);
    if (!original) return;
    const restored = structuredClone(original);
    setCountries((prev) => {
      const next = prev.map((c) => (c.id === countryId ? restored : c));
      saveCountries(next);
      return next;
    });
    if (activeCountryId === countryId) {
      applyCountryToEngine(restored);
    }
  };

  // Process rewards and 1v1 duel state transitions exactly once when driving finishes
  useEffect(() => {
    const prev = prevHudPhaseRef.current;
    prevHudPhaseRef.current = hud.phase;

    if (hud.phase !== 'finished' || prev !== 'driving') return;

    if (activeDuel) {
      if (activeDuel.mode === 'local_1v1' && activeDuel.currentTurn === 1) {
        const p1 = buildDuelRunSummary(activeDuel.player1Name, hud);
        setActiveDuel((curr) => (curr ? { ...curr, player1Result: p1 } : null));
        return;
      }

      if (activeDuel.mode === 'local_1v1' && activeDuel.currentTurn === 2 && activeDuel.player1Result) {
        const p2 = buildDuelRunSummary(activeDuel.player2Name, hud);
        const outcome = awardRunRewards({
          hud,
          routeHasRoundabout: activeRoute.roundabouts.length > 0,
          isTeacherLesson: teacherLessonActive,
          duelPlayed: true,
          duelWon: true,
        });
        setDriverProfile(outcome.profile);
        setLastRunReward(outcome);
        setDuelTop10State({ saved: false, saving: false, rank: null });
        setActiveDuel((curr) => (curr ? { ...curr, player2Result: p2 } : null));
        return;
      }

      if (activeDuel.mode === 'accept_student_challenge' && activeDuel.player1Result) {
        const p2 = buildDuelRunSummary(activeDuel.player2Name, hud);
        const verdict = evaluateLocalDuelWinner(activeDuel.player1Result, p2);
        const outcome = awardRunRewards({
          hud,
          routeHasRoundabout: activeRoute.roundabouts.length > 0,
          isTeacherLesson: false,
          duelPlayed: true,
          duelWon: verdict.winner === 'p2',
        });
        setDriverProfile(outcome.profile);
        setLastRunReward(outcome);
        setDuelTop10State({ saved: false, saving: false, rank: null });
        setActiveDuel((curr) => (curr ? { ...curr, player2Result: p2 } : null));
        if (activeDuel.challengeCode) {
          submitChallengeAttempt(activeDuel.challengeCode, p2).catch(() => {});
        }
        return;
      }
    }

    const outcome = awardRunRewards({
      hud,
      routeHasRoundabout: activeRoute.roundabouts.length > 0,
      isTeacherLesson: teacherLessonActive,
    });
    setDriverProfile(outcome.profile);
    setLastRunReward(outcome);
    emitToFlutter(
      'exam_finished',
      serializeExamResultForFlutter({
        hud,
        routeId: selectedRoute,
        routeName: activeRoute.name,
        countryId: activeCountry.id,
        countryName: activeCountry.name,
        sessionMode,
        studentId: flutterStudentId,
        studentName: flutterStudentName,
      }),
      flutterStudentId,
    );
  }, [hud.phase]);

  const handleSelectRoute = (id: RouteId) => {
    setSelectedRoute(id);
    setTeacherLessonActive(id === 'teacher_custom');
    activeRouteRef.current =
      id === 'teacher_custom' ? builtTeacherData.route : buildRouteForCountry(id, activeCountry);
    resetDecisionSession();
    instructorRef.current?.reset();
    setInstructorMsg(null);
    setInstructorHistory([]);
    if (id === 'teacher_custom') {
      engineRef.current?.loadCustomRoute(builtTeacherData.route);
    } else {
      engineRef.current?.loadRoute(id);
    }
  };

  const handleSelectTime = (tod: TimeOfDay) => {
    setTimeOfDay(tod);
    engineRef.current?.applyTimeOfDay(tod);
  };

  const handleSelectWeather = (mode: WeatherMode) => {
    setWeatherMode(mode);
    engineRef.current?.setWeatherMode(mode);
  };

  const handleSelectTransmission = (mode: TransmissionMode) => {
    setTransmissionMode(mode);
    engineRef.current?.setTransmissionMode(mode);
  };

  const handleToggleInstructor = (enabled?: boolean) => {
    const next = typeof enabled === 'boolean' ? enabled : !instructorEnabled;
    setInstructorEnabled(next);
    instructorEnabledRef.current = next;
    engineRef.current?.setInstructorSeated(next);
    if (!next) {
      instructorRef.current?.stopSpeech();
    }
  };

  const handleTogglePoliceMode = () => {
    const next = !policeModeEnabled;
    setPoliceModeEnabled(next);
    engineRef.current?.setPoliceModeEnabled(next);
  };

  const handleToggleInstructorVoice = () => {
    const next = !instructorVoice;
    setInstructorVoice(next);
    if (next) {
      setInstructorVoiceError(null);
      instructorRef.current?.unlockAudio();
    }
    instructorRef.current?.setVoiceEnabled(next);
  };

  const handleSelectSessionMode = (mode: DrivingSessionMode) => {
    setSessionMode(mode);
    engineRef.current?.setSessionMode(mode);
    instructorRef.current?.setSessionMode(mode);
    if (mode === 'guided' && !instructorEnabled) {
      setInstructorEnabled(true);
      instructorEnabledRef.current = true;
      engineRef.current?.setInstructorSeated(true);
    }
  };

  const prepareCoachAndEngineForStart = (modeOverride?: DrivingSessionMode) => {
    const effectiveMode = modeOverride ?? sessionMode;
    resetDecisionSession();
    setLastRunReward(null);
    instructorRef.current?.unlockAudio();
    instructorRef.current?.reset();
    instructorRef.current?.setSessionMode(effectiveMode);
    instructorRef.current?.setVoiceEnabled(instructorVoice);
    instructorRef.current?.setMuted(muted);
    setInstructorVoiceError(null);
    setInstructorMsg(null);
    setInstructorHistory([]);
    engineRef.current?.setSessionMode(effectiveMode);
    engineRef.current?.setInstructorSeated(instructorEnabled);
  };

  const handleStart = () => {
    setActiveDuel(null);
    setMobileSheetOpen(false);
    setTeacherLessonActive(selectedRoute === 'teacher_custom');
    prepareCoachAndEngineForStart();
    if (selectedRoute === 'teacher_custom') {
      engineRef.current?.startDrivingCustomRoute(builtTeacherData.route);
    } else {
      engineRef.current?.startDriving(selectedRoute);
    }
    emitToFlutter(
      'session_started',
      {
        routeId: selectedRoute,
        countryId: activeCountry.id,
        sessionMode,
        weatherMode,
        transmissionMode,
      },
      flutterStudentId,
    );
  };

  const handleStartTeacherLesson = (lesson: TeacherLessonConfig) => {
    setTeacherLesson(lesson);
    setSelectedRoute('teacher_custom');
    setTeacherLessonActive(true);
    setTeacherToolbarOpen(true);
    setActiveTeacherStationIdx(0);
    setActiveDuel(null);
    setShowTeacherModal(false);
    setSessionMode('guided');

    const built = buildTeacherLessonRoute(lesson, activeCountry);
    activeRouteRef.current = built.route;
    prepareCoachAndEngineForStart('guided');
    engineRef.current?.startDrivingCustomRoute(built.route);
  };

  const handleStartLocalDuel = (params: {
    player1Name: string;
    player2Name: string;
    routeId: RouteId;
  }) => {
    const routeObj =
      params.routeId === 'teacher_custom'
        ? builtTeacherData.route
        : buildRouteForCountry(params.routeId, activeCountry);

    setShowChallengeModal(false);
    setSelectedRoute(params.routeId);
    setTeacherLessonActive(params.routeId === 'teacher_custom');
    setSessionMode('exam');
    setDuelTop10State({ saved: false, saving: false, rank: null });
    setActiveDuel({
      mode: 'local_1v1',
      routeId: params.routeId,
      routeName: routeObj.name,
      countryId: activeCountry.id,
      player1Name: params.player1Name,
      player2Name: params.player2Name,
      currentTurn: 1,
      player1Result: null,
      player2Result: null,
    });

    activeRouteRef.current = routeObj;
    prepareCoachAndEngineForStart('exam');
    if (params.routeId === 'teacher_custom') {
      engineRef.current?.startDrivingCustomRoute(routeObj);
    } else {
      engineRef.current?.startDriving(params.routeId);
    }
  };

  const handleAcceptStudentChallenge = (
    challenge: StudentChallenge,
    responderName: string,
  ) => {
    const targetCountry =
      countries.find((c) => c.id === challenge.countryId) ?? activeCountry;
    if (targetCountry.id !== activeCountry.id) {
      setActiveCountryId(targetCountry.id);
      saveActiveCountryId(targetCountry.id);
      activeCountryRef.current = targetCountry;
      engineRef.current?.setCountryConfig(targetCountry);
    }

    const safeRouteId: RouteId =
      challenge.routeId === 'urban_practice' ||
      challenge.routeId === 'boulevard_multilane' ||
      challenge.routeId === 'highway_multilane' ||
      challenge.routeId === 'full_exam'
        ? challenge.routeId
        : 'urban_practice';

    const routeObj = buildRouteForCountry(safeRouteId, targetCountry);
    setShowChallengeModal(false);
    setSelectedRoute(safeRouteId);
    setTeacherLessonActive(false);
    setSessionMode('exam');
    setDuelTop10State({ saved: false, saving: false, rank: null });
    setActiveDuel({
      mode: 'accept_student_challenge',
      routeId: safeRouteId,
      routeName: routeObj.name,
      countryId: targetCountry.id,
      player1Name: challenge.challengerName,
      player2Name: responderName,
      currentTurn: 2,
      player1Result: challenge.challengerResult,
      player2Result: null,
      challengeCode: challenge.code,
    });

    activeRouteRef.current = routeObj;
    prepareCoachAndEngineForStart('exam');
    engineRef.current?.startDriving(safeRouteId);
  };

  const handleStartPlayer2Turn = () => {
    if (!activeDuel) return;
    setActiveDuel((curr) => (curr ? { ...curr, currentTurn: 2 } : null));
    prepareCoachAndEngineForStart('exam');
    if (activeDuel.routeId === 'teacher_custom') {
      engineRef.current?.startDrivingCustomRoute(builtTeacherData.route);
    } else {
      engineRef.current?.startDriving(activeDuel.routeId);
    }
  };

  const handleRematchDuel = () => {
    if (!activeDuel) return;
    setDuelTop10State({ saved: false, saving: false, rank: null });
    if (activeDuel.mode === 'local_1v1') {
      setActiveDuel((curr) =>
        curr ? { ...curr, currentTurn: 1, player1Result: null, player2Result: null } : null,
      );
    } else {
      setActiveDuel((curr) => (curr ? { ...curr, currentTurn: 2, player2Result: null } : null));
    }
    prepareCoachAndEngineForStart('exam');
    if (activeDuel.routeId === 'teacher_custom') {
      engineRef.current?.startDrivingCustomRoute(builtTeacherData.route);
    } else {
      engineRef.current?.startDriving(activeDuel.routeId);
    }
  };

  const handleSaveDuelWinnerToTop10 = async () => {
    if (!activeDuel || !activeDuel.player1Result || !activeDuel.player2Result) return;
    const verdict = evaluateLocalDuelWinner(activeDuel.player1Result, activeDuel.player2Result);
    const winningSummary =
      verdict.winner === 'p1' ? activeDuel.player1Result : activeDuel.player2Result;

    setDuelTop10State({ saved: false, saving: true, rank: null });
    try {
      const rankTitle = getDriverRankInfo(driverProfile.xp).current.title;
      const syntheticHud: HudSnapshot = {
        ...hud,
        score: winningSummary.score,
        passed: winningSummary.passed,
        elapsedSec: winningSummary.elapsedSec,
        counts: {
          compliant: winningSummary.compliantCount,
          minor: winningSummary.minorErrors,
          medium: winningSummary.mediumErrors,
          grave: winningSummary.graveErrors,
          veryGrave: winningSummary.veryGraveErrors,
        },
      };
      const res = await submitLeaderboardScore({
        driverName: winningSummary.driverName,
        country: activeCountry,
        routeId: activeDuel.routeId,
        routeName: activeDuel.routeName,
        hud: syntheticHud,
        rankTitle,
      });
      if (res.rankPosition !== null) {
        setDriverProfile(unlockTop10BadgeIfNeeded());
      }
      setDuelTop10State({ saved: true, saving: false, rank: res.rankPosition });
    } catch {
      setDuelTop10State({ saved: false, saving: false, rank: null });
    }
  };

  const handleReturnToMenu = () => {
    resetDecisionSession();
    setActiveDuel(null);
    setTeacherLessonActive(false);
    setActiveTeacherStationIdx(null);
    instructorRef.current?.reset();
    setInstructorMsg(null);
    setInstructorHistory([]);
    engineRef.current?.returnToMenu();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
    instructorRef.current?.setMuted(next);
  };

  const handleToggleParkingAssist = () => {
    setParkingAssistEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setParkingAssistEnabled(next);
      return next;
    });
  };

  const progressPct = Math.min(100, (hud.distanceM / Math.max(1, hud.totalLengthM)) * 100);
  const isCriticalEvent =
    hud.latestEvent?.severity === 'grave' || hud.latestEvent?.severity === 'very_grave';

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#0b0f17] text-slate-100">
      {/* Isolated Full-Bleed WebGL 3D Viewport */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 w-full h-full touch-none ${
          hud.phase === 'paused' || hud.phase === 'replay' ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        aria-label="Simulador 3D de condução e regras de trânsito"
      />

      {/* Graceful WebGL fallback */}
      {webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-6 bg-[#0b0f17]">
          <div className="max-w-md p-6 rounded-xl bg-[#131926] border border-white/10 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto mb-3" />
            <h1 className="font-display text-lg font-bold text-white">WebGL Indisponível</h1>
            <p className="text-sm text-slate-300 mt-2">{webglError}</p>
          </div>
        </div>
      )}

      {/* START MENU OVERLAY (Mobile-first safe-area scrollable sheet / Desktop obsidian card) */}
      {hud.phase === 'menu' && !webglError && (
        <div
          className="absolute inset-0 z-20 pointer-events-none flex items-end sm:items-center p-2.5 sm:p-7"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          }}
        >
          <div
            className="pointer-events-auto w-full max-w-[440px] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3.5rem)] overflow-y-auto rounded-2xl border border-white/12 shadow-2xl p-4 sm:p-5 backdrop-blur-md"
            style={{ backgroundColor: 'rgba(11, 16, 26, 0.92)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <span className="font-display text-sm font-semibold tracking-wide text-sky-400">
                ViaReal 3D
              </span>
              <button
                type="button"
                onClick={() => setShowSignGuide(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                Manual de Sinais
              </button>
            </div>

            <h1
              className="font-display text-xl sm:text-2xl font-bold text-white mt-1.5 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Simulador de Regras e Sinais
            </h1>

            {/* Compact Country & Traffic Code Strip */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-400">País &amp; Código</span>
                <button
                  type="button"
                  onClick={() => setCountryModalTab('reference')}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Quadro Oficial
                </button>
              </div>
              <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[#0f172a] border border-white/10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CountryFlagBadge
                    colors={activeCountry.flagColors}
                    code={activeCountry.code}
                  />
                  <span className="text-sm font-semibold text-white truncate">
                    {activeCountry.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCountryModalTab('select')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/7 hover:bg-white/12 border border-white/10 text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-400" />
                    Países
                  </button>
                  <button
                    type="button"
                    onClick={() => setCountryModalTab('submit')}
                    title="Configurar ou submeter regras"
                    aria-label="Configurar ou submeter regras"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/12 hover:bg-sky-500/22 border border-sky-400/35 text-xs font-medium text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Regras
                  </button>
                </div>
              </div>
            </div>

            {/* Modo de Condução — 3D Illustrated Clean Cards */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-2">Modo de Condução</div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      id: 'exam',
                      label: 'Exame Prático',
                      hint: 'Avaliação oficial completa com polícia ativa',
                      activeBorder: 'border-sky-400/80 ring-1 ring-sky-400/30',
                      activeText: 'text-white',
                    },
                    {
                      id: 'guided',
                      label: 'Aula Guiada',
                      hint: 'Instrutor orienta passo a passo sem detenção',
                      activeBorder: 'border-emerald-400/80 ring-1 ring-emerald-400/30',
                      activeText: 'text-white',
                    },
                  ] as const
                ).map((mode) => {
                  const active = sessionMode === mode.id;
                  const iconKey = `mode_${mode.id}`;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      title={mode.hint}
                      onClick={() => handleSelectSessionMode(mode.id)}
                      className={`group flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border bg-[#0f172a] transition-all cursor-pointer ${
                        active
                          ? `${mode.activeBorder} shadow-lg`
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#0f172a] flex items-center justify-center shrink-0">
                        {!failedMenuIcons[iconKey] ? (
                          <img
                            src={MODE_ICONS[mode.id]}
                            alt={mode.label}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMenuIcons((prev) => ({ ...prev, [iconKey]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : mode.id === 'exam' ? (
                          <CheckCircle2 className="w-8 h-8 text-sky-400" />
                        ) : (
                          <UserCheck className="w-8 h-8 text-emerald-400" />
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold tracking-tight text-center leading-tight ${
                          active ? mode.activeText : 'text-slate-200 group-hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Percurso — 3D Illustrated Clean Cards */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-2">Percurso</div>
              <div className="grid grid-cols-2 gap-2.5">
                {routeChoices.map((r) => {
                  const active = selectedRoute === r.id;
                  const shortName = ROUTE_SHORT_NAMES[r.id] ?? r.name;
                  const iconKey = `route_${r.id}`;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      title={r.subtitle}
                      onClick={() => handleSelectRoute(r.id)}
                      className={`group flex flex-col items-center justify-center gap-2 px-3 py-3 rounded-xl border bg-[#0f172a] transition-all cursor-pointer ${
                        active
                          ? 'border-sky-400/80 ring-1 ring-sky-400/30 shadow-lg'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#0f172a] flex items-center justify-center shrink-0">
                        {!failedMenuIcons[iconKey] && ROUTE_ICONS[r.id] ? (
                          <img
                            src={ROUTE_ICONS[r.id]}
                            alt={shortName}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMenuIcons((prev) => ({ ...prev, [iconKey]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : r.id === 'open_city' ? (
                          <MapIcon className="w-8 h-8 text-emerald-400" />
                        ) : (
                          <Gamepad2 className="w-8 h-8 text-sky-400" />
                        )}
                      </div>
                      <span
                        className={`text-xs font-semibold tracking-tight text-center leading-tight ${
                          active ? 'text-white' : 'text-slate-200 group-hover:text-white'
                        }`}
                      >
                        {shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ferramentas do Professor, Desafio 1v1 & Top 10 / Prémios — 3D Illustrated Clean Cards */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-2">
                Professor · Desafios · Ranking
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'teacher',
                      label: 'Aula Professor',
                      hint: 'Adicionar rotundas, cruzamentos, entroncamentos e ensinar com câmaras 360° e Replay',
                      img: TOOL_ICONS.teacher,
                      onClick: () => setShowTeacherModal(true),
                      FallbackIcon: GraduationCap,
                      fallbackColor: 'text-sky-400',
                    },
                    {
                      id: 'challenge',
                      label: 'Desafio 1v1',
                      hint: 'Desafiar outro condutor ou aluno no mesmo percurso',
                      img: TOOL_ICONS.challenge,
                      onClick: () => setShowChallengeModal(true),
                      FallbackIcon: Swords,
                      fallbackColor: 'text-amber-300',
                    },
                    {
                      id: 'ranking',
                      label: 'Top 10 & Prémios',
                      hint: 'Classificação Top 10 melhores, XP e medalhas',
                      img: TOOL_ICONS.ranking,
                      onClick: () => setLeaderboardModalTab('leaderboard'),
                      FallbackIcon: Trophy,
                      fallbackColor: 'text-yellow-300',
                    },
                  ] as const
                ).map((item) => {
                  const iconKey = `tool_${item.id}`;
                  const Icon = item.FallbackIcon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.hint}
                      onClick={item.onClick}
                      className="group flex flex-col items-center justify-center gap-1.5 px-2 py-2.5 rounded-xl border border-white/10 hover:border-sky-400/55 bg-[#0f172a] transition-all cursor-pointer"
                    >
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#0f172a] flex items-center justify-center shrink-0">
                        {!failedMenuIcons[iconKey] ? (
                          <img
                            src={item.img}
                            alt={item.label}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedMenuIcons((prev) => ({ ...prev, [iconKey]: true }))
                            }
                            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <Icon className={`w-7 h-7 ${item.fallbackColor}`} />
                        )}
                      </div>
                      <span className="text-[11px] font-semibold tracking-tight text-center leading-tight text-slate-200 group-hover:text-white">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lighting / Time of Day */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-1.5">Iluminação</div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#090d14] border border-white/8">
                {(
                  [
                    { id: 'morning', label: 'Manhã', Icon: Sun },
                    { id: 'golden', label: 'Tarde', Icon: Sunset },
                    { id: 'dusk', label: 'Crepúsculo', Icon: Moon },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectTime(id)}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      timeOfDay === id
                        ? 'bg-slate-100 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Weather & Gearbox Selectors */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-1.5">Clima & Pista</div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#090d14] border border-white/8">
                  {(
                    [
                      { id: 'clear', label: 'Limpo', Icon: Sun },
                      { id: 'rain', label: 'Chuva', Icon: CloudRain },
                      { id: 'storm', label: 'Temp.', Icon: CloudLightning },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectWeather(id)}
                      className={`flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        weatherMode === id
                          ? 'bg-sky-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-400 mb-1.5">Caixa & Embreagem</div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090d14] border border-white/8">
                  {(
                    [
                      { id: 'automatic', label: 'Automática' },
                      { id: 'manual', label: 'Manual (5+R)' },
                    ] as const
                  ).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectTransmission(id)}
                      className={`py-1.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        transmissionMode === id
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Compact Driving Companion Toggles */}
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-400 mb-1.5">Acompanhamento</div>
              <div className="grid grid-cols-1 gap-2">
                <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#0f172a] border border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-sky-400/60 bg-[#182234] flex items-center justify-center">
                      <img
                        src={INSTRUCTOR_PREVIEW_IMG}
                        alt="Instrutor Carlos"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <span className="text-xs font-semibold text-white truncate">
                      Instrutor Carlos
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleInstructor()}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        instructorEnabled
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-white/8 text-slate-300 hover:bg-white/14'
                      }`}
                    >
                      {instructorEnabled ? 'Ativo' : 'Off'}
                    </button>
                    {instructorEnabled && (
                      <button
                        type="button"
                        onClick={handleToggleInstructorVoice}
                        title={instructorVoice ? 'Desativar voz' : 'Ativar voz'}
                        aria-label={instructorVoice ? 'Desativar voz' : 'Ativar voz'}
                        className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                          instructorVoice
                            ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                            : 'bg-white/5 border-white/10 text-slate-400'
                        }`}
                      >
                        {instructorVoice ? (
                          <Volume2 className="w-3.5 h-3.5" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[#0f172a] border border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full shrink-0 border border-blue-400/50 bg-[#121c33] flex items-center justify-center">
                      <Shield className="w-4 h-4 text-blue-300" />
                    </div>
                    <span className="text-xs font-semibold text-white truncate">
                      Polícia de Trânsito
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleTogglePoliceMode}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      policeModeEnabled
                        ? 'bg-blue-500 text-white'
                        : 'bg-white/8 text-slate-300 hover:bg-white/14'
                    }`}
                  >
                    {policeModeEnabled ? 'Ativo' : 'Off'}
                  </button>
                </div>
              </div>
            </div>

            {/* Primary Sticky CTA + Desktop-only Keyboard Hint */}
            <div className="sticky bottom-0 -mx-4 sm:-mx-5 px-4 sm:px-5 pt-3 pb-1 mt-4 border-t border-white/10 bg-[#0b101a]/95 backdrop-blur-md">
              <button
                type="button"
                onClick={handleStart}
                className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 font-display text-sm sm:text-base font-bold tracking-wide transition-all cursor-pointer shadow-lg"
              >
                Iniciar Condução · {activeCountry.name}
              </button>
              <div className="hidden lg:block mt-2 text-center text-[11px] text-slate-400 font-mono-num">
                WASD · Shift Embr. · U/J Marchas · M Caixa · R Clima · V Limpa-vidros · C Câmara
              </div>
              {flutterEmbedded && (
                <button
                  type="button"
                  onClick={() => emitToFlutter('request_exit', { from: 'menu' }, flutterStudentId)}
                  className="mt-2 w-full min-h-[40px] py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/6 hover:bg-white/12 transition-colors cursor-pointer"
                >
                  Voltar à Aplicação
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE DRIVING HUD (Unobstructed 3D Center Viewport — Hidden cleanly during Pause 360° Free View) */}
      {(hud.phase === 'driving' || (hud.phase === 'paused' && !hud.pauseFreeCamera)) && (
        <>
          {/* MOBILE UNIFIED ZERO-OVERLAP HUD STACK (< lg): Hidden cleanly during Police Fine/Arrest Cinematics */}
          {!hud.policeArrest && !hud.policeFine && (
          <div
            className="lg:hidden fixed top-0 inset-x-0 z-25 pointer-events-none flex flex-col gap-1.5"
            style={{
              paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
              paddingLeft: 'max(0.6rem, env(safe-area-inset-left))',
              paddingRight: 'max(0.6rem, env(safe-area-inset-right))',
            }}
          >
            {/* Row 1: Compact Single-Line Top Bar */}
            <div className="flex items-center justify-between gap-2 w-full">
              {/* Left Cluster: Optional Flutter Back + Speed Limit + Live Speed/Gear + Score */}
              <div
                className="pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-white/12 shadow-lg backdrop-blur-md min-w-0"
                style={{ backgroundColor: 'rgba(11, 15, 23, 0.88)' }}
              >
                {flutterEmbedded && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hud.phase === 'driving') engineRef.current?.togglePause();
                      emitToFlutter(
                        'request_exit',
                        { from: 'driving_hud', score: hud.score },
                        flutterStudentId,
                      );
                    }}
                    aria-label="Voltar à Aplicação"
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg bg-white/8 text-slate-200 active:scale-95 cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <TrafficSignIcon
                  type={speedToSignType(hud.activeSpeedLimit)}
                  size={32}
                  stopText={activeCountry.stopText}
                />

                <div className="flex items-baseline gap-1 shrink-0">
                  <span
                    className={`font-display text-2xl font-bold tabular-nums leading-none ${
                      hud.isSpeeding ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">km/h</span>
                </div>

                <div className="h-6 w-px bg-white/12 shrink-0" />

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    handleSelectTransmission(
                      hud.transmissionMode === 'automatic' ? 'manual' : 'automatic',
                    );
                  }}
                  aria-label="Alternar caixa automática ou manual"
                  className={`px-2 py-1 rounded-md border text-center shrink-0 cursor-pointer active:scale-95 ${
                    hud.transmissionMode === 'manual'
                      ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                      : 'bg-white/6 border-white/10 text-sky-300'
                  }`}
                >
                  <div className="font-display text-xs font-bold leading-none tabular-nums">
                    {hud.gear}
                  </div>
                  <div className="text-[8px] text-slate-400 leading-none mt-0.5">
                    {hud.transmissionMode === 'manual' ? 'MAN' : 'AUT'}
                  </div>
                </button>

                <div className="h-6 w-px bg-white/12 shrink-0" />

                <div className="text-right shrink-0">
                  <div
                    className={`font-display text-base font-bold tabular-nums leading-none ${
                      hud.score >= 80
                        ? 'text-emerald-400'
                        : hud.score >= 70
                          ? 'text-amber-300'
                          : 'text-rose-400'
                    }`}
                  >
                    {hud.score}
                    <span className="text-[9px] font-normal text-slate-400 ml-0.5">pts</span>
                  </div>
                  <div className="w-11 h-1 bg-white/12 rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full bg-sky-400 transition-all duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Right Cluster: 3 Generous 42px Thumb Actions */}
              <div
                className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl border border-white/12 shadow-lg backdrop-blur-md shrink-0"
                style={{ backgroundColor: 'rgba(11, 15, 23, 0.88)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    engineRef.current?.cycleCameraMode();
                  }}
                  aria-label="Alternar Câmara"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/6 active:bg-white/16 text-sky-300 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    setMobileSheetOpen((v) => !v);
                  }}
                  aria-label="Opções de condução"
                  className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    mobileSheetOpen
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-white/6 active:bg-white/16 text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    engineRef.current?.togglePause();
                  }}
                  aria-label={hud.phase === 'paused' ? 'Retomar' : 'Pausa'}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/6 active:bg-white/16 text-slate-200 cursor-pointer"
                >
                  {hud.phase === 'paused' ? (
                    <Play className="w-4 h-4" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Row 2: SINGLE PRIORITY CONTEXT BANNER (Strictly ONE card at a time -> ZERO overlap ever!) */}
            {!hud.policeArrest && !hud.policeFine && (
              <div className="w-full max-w-md mx-auto">
                {hud.engineStalled ? (
                  <div
                    className="pointer-events-auto w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-amber-400/60 text-amber-100 text-xs font-semibold shadow-lg backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Power className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">Motor desligado</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic([15, 25, 15]);
                        engineRef.current?.startEngineIgnition();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-400 active:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Ligar Motor
                    </button>
                  </div>
                ) : hud.inStopZone ? (
                  <div
                    className="w-full px-3 py-2 rounded-xl border border-rose-400/55 shadow-lg backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(28, 12, 16, 0.90)' }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-rose-200">
                      <span>Zona {activeCountry.stopText} — Imobilize antes da linha</span>
                      <span className="font-mono-num text-[11px] text-emerald-300">
                        {Math.round(hud.stopHoldProgress * 100)}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${Math.round(hud.stopHoldProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                ) : hud.latestEvent ? (
                  <div
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border shadow-lg backdrop-blur-md ${
                      hud.latestEvent.severity === 'compliant'
                        ? 'border-emerald-400/45'
                        : isCriticalEvent
                          ? 'border-rose-400/70'
                          : 'border-amber-400/55'
                    }`}
                    style={{
                      backgroundColor:
                        hud.latestEvent.severity === 'compliant'
                          ? 'rgba(10, 28, 22, 0.90)'
                          : isCriticalEvent
                            ? 'rgba(42, 12, 18, 0.94)'
                            : 'rgba(30, 22, 10, 0.92)',
                    }}
                  >
                    <div className="shrink-0">
                      {hud.latestEvent.severity === 'compliant' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : isCriticalEvent ? (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {hud.latestEvent.title}
                      </div>
                      <div className="text-[10.5px] text-slate-300 truncate">
                        {hud.latestEvent.detail}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono-num text-xs font-bold ${
                        hud.latestEvent.pointsDelta > 0 ? 'text-emerald-400' : 'text-rose-300'
                      }`}
                    >
                      {hud.latestEvent.pointsDelta > 0
                        ? `+${hud.latestEvent.pointsDelta}`
                        : hud.latestEvent.pointsDelta}
                    </span>
                  </div>
                ) : hud.parkingAssist ? (
                  <ParkingAssistantHud
                    assist={hud.parkingAssist}
                    compact
                    onToggleGuides={handleToggleParkingAssist}
                  />
                ) : hud.inRoundaboutZone ? (
                  <div
                    className="w-full px-3 py-1.5 rounded-xl border border-sky-400/50 text-center text-[11.5px] font-semibold text-sky-200 shadow-lg backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(11, 24, 42, 0.90)' }}
                  >
                    Rotunda — Ceda passagem e saia com pisca direito
                  </div>
                ) : hud.tireSlip > 0.36 ? (
                  <div
                    className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border border-sky-400/50 text-sky-100 text-[11.5px] font-medium shadow-lg backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
                  >
                    <Droplets className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Pista escorregadia ({Math.round(hud.gripFactor * 100)}%) — Reduza a velocidade</span>
                  </div>
                ) : hud.postFineGraceActive ? (
                  <div
                    className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border border-emerald-400/50 text-emerald-200 text-[11.5px] font-medium shadow-lg backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(6, 78, 59, 0.88)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>Regresse com segurança à sua via</span>
                  </div>
                ) : instructorEnabled ? (
                  <InstructorAvatarCard
                    message={instructorMsg}
                    history={instructorHistory}
                    voiceEnabled={instructorVoice && !muted}
                    isSpeaking={instructorSpeaking}
                    voiceError={instructorVoiceError}
                    defensiveRating={defensiveRating}
                    stopText={activeCountry.stopText}
                    mobileCompact
                    onToggleVoice={handleToggleInstructorVoice}
                    onHide={() => handleToggleInstructor(false)}
                  />
                ) : null}
              </div>
            )}

            {/* Row 3: Slim Non-Overlapping Upcoming Sign / Light Chip (plus optional portrait hint if no sign) */}
            {!hud.policeArrest && !hud.policeFine && (
              <div className="flex items-center justify-between gap-2 w-full">
                {(hud.upcomingSign || hud.upcomingLight) ? (
                  <div
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-white/10 backdrop-blur-md shadow"
                    style={{ backgroundColor: 'rgba(11, 15, 23, 0.80)' }}
                  >
                    {hud.upcomingSign && (
                      <div className="flex items-center gap-1.5">
                        <TrafficSignIcon
                          type={hud.upcomingSign.type}
                          size={20}
                          stopText={activeCountry.stopText}
                        />
                        <span className="text-[11px] font-medium text-slate-100 whitespace-nowrap">
                          {hud.upcomingSign.label}
                        </span>
                        <span className="font-mono-num text-[10px] text-slate-400">
                          {hud.upcomingSign.distanceM}m
                        </span>
                      </div>
                    )}
                    {hud.upcomingSign && hud.upcomingLight && (
                      <span className="text-slate-600">·</span>
                    )}
                    {hud.upcomingLight && (
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            hud.upcomingLight.state === 'red'
                              ? 'bg-rose-500'
                              : hud.upcomingLight.state === 'amber'
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                          }`}
                        />
                        <span className="font-mono-num text-[10px] text-slate-300">
                          {hud.upcomingLight.distanceM}m
                        </span>
                      </div>
                    )}
                  </div>
                ) : isNarrowPortrait && !dismissedPortraitHint && !hud.parkingAssist ? (
                  <div
                    className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-400/30 text-[10.5px] text-sky-100 backdrop-blur-md"
                    style={{ backgroundColor: 'rgba(11, 18, 32, 0.82)' }}
                  >
                    <Smartphone className="w-3 h-3 text-sky-400 rotate-90 shrink-0" />
                    <span>Horizontal dá mais visão</span>
                    <button
                      type="button"
                      onClick={() => setDismissedPortraitHint(true)}
                      aria-label="Dispensar dica"
                      className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          )}

          {/* MOBILE SLIDE-UP QUICK CONTROLS DRAWER (Clima, Limpa-Vidros, Volante/Botões, Luzes, Buzina, Caixa, Extras) */}
          {mobileSheetOpen && (
            <div
              className="lg:hidden fixed inset-0 z-35 flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
              onClick={() => setMobileSheetOpen(false)}
            >
              <div
                className="w-full max-w-lg rounded-t-3xl border-t border-white/15 bg-[#0e1420] shadow-2xl px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[82dvh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-10 h-1.5 rounded-full bg-slate-600 mx-auto mb-3" />
                <div className="flex items-center justify-between mb-3">
                  <span className="font-display text-sm font-bold text-white">
                    Controlos Rápidos · {activeCountry.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    aria-label="Fechar painel"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/8 text-slate-300 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Row 1: Direção (Volante Tátil vs Botões) & Caixa (Auto vs Manual) */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Direção Mobile</div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090d14] border border-white/8">
                      <button
                        type="button"
                        onClick={() => setSteeringStyle('wheel')}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          steeringStyle === 'wheel'
                            ? 'bg-sky-400 text-slate-950'
                            : 'text-slate-300'
                        }`}
                      >
                        Volante
                      </button>
                      <button
                        type="button"
                        onClick={() => setSteeringStyle('buttons')}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          steeringStyle === 'buttons'
                            ? 'bg-sky-400 text-slate-950'
                            : 'text-slate-300'
                        }`}
                      >
                        Botões
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Caixa</div>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090d14] border border-white/8">
                      <button
                        type="button"
                        onClick={() => handleSelectTransmission('automatic')}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          hud.transmissionMode === 'automatic'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300'
                        }`}
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectTransmission('manual')}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                          hud.transmissionMode === 'manual'
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>
                </div>

                {/* Row 2: Clima & Limpa-Vidros */}
                <div className="grid grid-cols-2 gap-2.5 mb-3">
                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Clima</div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#090d14] border border-white/8">
                      {(['clear', 'rain', 'storm'] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleSelectWeather(w)}
                          className={`min-h-[38px] rounded-lg text-[11px] font-semibold cursor-pointer ${
                            hud.weatherMode === w
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-300'
                          }`}
                        >
                          {w === 'clear' ? 'Sol' : w === 'rain' ? 'Chuva' : 'Temp.'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-slate-400 mb-1">Limpa-Vidros</div>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.cycleWiperMode()}
                      className={`w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                        hud.wiperMode !== 'off'
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'bg-white/6 border-white/10 text-slate-200'
                      }`}
                    >
                      <Droplets className="w-4 h-4" />
                      <span>{WIPER_LABELS[hud.wiperMode]}</span>
                    </button>
                  </div>
                </div>

                {/* Row 3: Vehicle Utility Buttons (44px touch targets) */}
                <div className="grid grid-cols-4 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cycleHeadlights()}
                    className={`min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                      hud.headlightMode !== 'off'
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-white/6 border-white/10 text-slate-200'
                    }`}
                  >
                    <Lightbulb className="w-4 h-4" />
                    <span>{HEADLIGHT_LABELS[hud.headlightMode]}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleHazardLights()}
                    className={`min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                      hud.hazardLights
                        ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                        : 'bg-white/6 border-white/10 text-slate-200'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span>4 Piscas</span>
                  </button>

                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.triggerHorn(true)}
                    onPointerUp={() => engineRef.current?.triggerHorn(false)}
                    onPointerCancel={() => engineRef.current?.triggerHorn(false)}
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl border bg-white/6 border-white/10 text-slate-200 active:bg-white/15 text-[11px] font-semibold cursor-pointer"
                  >
                    <Megaphone className="w-4 h-4" />
                    <span>Buzina</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-xl border bg-white/6 border-white/10 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-sky-300" />}
                    <span>{muted ? 'Mudo' : 'Som'}</span>
                  </button>
                </div>

                {/* Row 4: Instructor, Police, Guide, Replay */}
                <div className="grid grid-cols-4 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => handleToggleInstructor()}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                      instructorEnabled
                        ? 'bg-sky-500/18 border-sky-400/50 text-sky-200'
                        : 'bg-white/6 border-white/10 text-slate-300'
                    }`}
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Instrutor</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePoliceMode}
                    className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                      policeModeEnabled
                        ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                        : 'bg-white/6 border-white/10 text-slate-300'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    <span>Polícia</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      if (hud.phase === 'driving') engineRef.current?.togglePause();
                      setShowSignGuide(true);
                    }}
                    className="min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border bg-white/6 border-white/10 text-slate-200 text-[10px] font-semibold cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Sinais</span>
                  </button>

                  <button
                    type="button"
                    disabled={!replaySnap.hasFrames && hud.elapsedSec < 0.2}
                    onClick={() => {
                      const eng = engineRef.current;
                      if (!eng) return;
                      setMobileSheetOpen(false);
                      if (hud.phase === 'driving') eng.togglePause();
                      setReplayReturnLabel('Voltar à Condução');
                      eng.enterReplay(undefined, 'paused');
                    }}
                    className="min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl border bg-white/6 border-white/10 text-sky-200 disabled:opacity-40 text-[10px] font-semibold cursor-pointer"
                  >
                    <Film className="w-4 h-4" />
                    <span>Replay 3D</span>
                  </button>
                </div>

                {/* Row 5: Restart / Menu / Back to Flutter */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleStart}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-white/8 text-slate-100 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reiniciar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      if (flutterEmbedded) {
                        emitToFlutter('request_exit', { from: 'quick_sheet', score: hud.score }, flutterStudentId);
                      } else {
                        handleReturnToMenu();
                      }
                    }}
                    className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-semibold cursor-pointer"
                  >
                    {flutterEmbedded ? 'Voltar ao App' : 'Menu Principal'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* DESKTOP Top-Left Telemetry & Active Road Signage Strip (lg+) */}
          <div className="hidden lg:flex absolute top-4 left-4 z-20 flex-col gap-2.5 pointer-events-none max-w-[calc(100vw-2rem)]">
            <div
              className="pointer-events-auto flex items-center gap-3.5 px-4 py-2.5 rounded-xl border border-white/12 shadow-lg"
              style={{ backgroundColor: 'rgba(11, 15, 23, 0.88)' }}
            >
              {/* Active Speed Limit & Mandatory/Prohibition Signs */}
              <div className="flex items-center gap-1.5 shrink-0">
                <TrafficSignIcon
                  type={speedToSignType(hud.activeSpeedLimit)}
                  size={42}
                  stopText={activeCountry.stopText}
                />
                {hud.noOvertakeActive && <TrafficSignIcon type="NO_OVERTAKE" size={34} />}
                {hud.noHornActive && <TrafficSignIcon type="NO_HORN" size={34} />}
                {hud.mandatoryLightsActive && <TrafficSignIcon type="MANDATORY_LIGHTS" size={34} />}
              </div>

              <div className="h-9 w-px bg-white/12 shrink-0" />

              {/* Score & Zone Readout */}
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
                  <CountryFlagBadge
                    colors={activeCountry.flagColors}
                    code={activeCountry.code}
                    size="sm"
                  />
                  <span className="truncate max-w-[140px] sm:max-w-[210px] text-slate-200 font-medium">
                    {hud.zoneName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-slate-300">
                    {(hud.distanceM / 1000).toFixed(2)} / {(hud.totalLengthM / 1000).toFixed(2)} km
                  </span>
                </div>

                {/* Progress hairline */}
                <div className="w-44 sm:w-56 h-1.5 bg-white/10 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="h-9 w-px bg-white/12 shrink-0" />

              {/* Exam Score */}
              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-400 leading-none">Avaliação</div>
                <div
                  className={`font-display text-2xl font-bold tabular-nums leading-tight mt-0.5 ${
                    hud.score >= 80
                      ? 'text-emerald-400'
                      : hud.score >= 70
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {hud.score}
                  <span className="text-xs font-normal text-slate-400 ml-0.5">pts</span>
                </div>
              </div>
            </div>

            {/* Upcoming Sign / Traffic Light Preview Strip (Only when approaching within ~100m) */}
            {(hud.upcomingSign || hud.upcomingLight) && (
              <div
                className="inline-flex items-center gap-3 self-start px-3.5 py-2 rounded-lg border border-white/10"
                style={{ backgroundColor: 'rgba(11, 15, 23, 0.84)' }}
              >
                {hud.upcomingSign && (
                  <div className="flex items-center gap-2.5">
                    <TrafficSignIcon
                      type={hud.upcomingSign.type}
                      size={30}
                      stopText={activeCountry.stopText}
                    />
                    <div className="text-xs leading-tight">
                      <div className="text-slate-100 font-medium whitespace-nowrap">
                        {hud.upcomingSign.label}
                      </div>
                      <div className="font-mono-num text-slate-400">
                        a {hud.upcomingSign.distanceM} m
                      </div>
                    </div>
                  </div>
                )}

                {hud.upcomingSign && hud.upcomingLight && (
                  <div className="h-6 w-px bg-white/12" />
                )}

                {hud.upcomingLight && (
                  <div className="flex items-center gap-2.5">
                    <div className="flex flex-col gap-0.5 p-1 rounded bg-slate-950 border border-white/15">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          hud.upcomingLight.state === 'red' ? 'bg-rose-500' : 'bg-rose-950'
                        }`}
                      />
                      <span
                        className={`w-2 h-2 rounded-full ${
                          hud.upcomingLight.state === 'amber' ? 'bg-amber-400' : 'bg-amber-950'
                        }`}
                      />
                      <span
                        className={`w-2 h-2 rounded-full ${
                          hud.upcomingLight.state === 'green' ? 'bg-emerald-400' : 'bg-emerald-950'
                        }`}
                      />
                    </div>
                    <div className="text-xs leading-tight">
                      <div className="text-slate-100 font-medium whitespace-nowrap">
                        Semáforo:{' '}
                        {hud.upcomingLight.state === 'red'
                          ? 'Vermelho'
                          : hud.upcomingLight.state === 'amber'
                            ? 'Amarelo'
                            : 'Verde'}
                      </div>
                      <div className="font-mono-num text-slate-400">
                        a {hud.upcomingLight.distanceM} m
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Active 1v1 Duel / Student Challenge Status Strip */}
            {activeDuel && (
              <div
                className="pointer-events-auto inline-flex items-center gap-2.5 self-start px-3.5 py-2 rounded-lg border border-amber-400/45 text-xs"
                style={{ backgroundColor: 'rgba(20, 17, 10, 0.90)' }}
              >
                <Swords className="w-4 h-4 text-amber-300 shrink-0" />
                <div className="leading-tight">
                  <div className="font-semibold text-white whitespace-nowrap">
                    {activeDuel.mode === 'local_1v1'
                      ? `Duelo 1v1 · Turno ${activeDuel.currentTurn}/2: ${
                          activeDuel.currentTurn === 1
                            ? activeDuel.player1Name
                            : activeDuel.player2Name
                        }`
                      : `Desafio ${activeDuel.challengeCode ?? ''} · ${activeDuel.player2Name}`}
                  </div>
                  {activeDuel.player1Result && (
                    <div className="text-[11px] text-amber-200 font-mono-num">
                      Meta de {activeDuel.player1Result.driverName}: {activeDuel.player1Result.score} pts ·{' '}
                      {activeDuel.player1Result.totalErrors} erros
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* TOP-RIGHT TEACHER PRACTICAL DEMONSTRATION TOOLBAR (When teaching a custom lesson) */}
          {teacherLessonActive && !hud.policeArrest && !hud.policeFine && (
            <div className="fixed top-[calc(env(safe-area-inset-top,0px)+60px)] right-2.5 lg:top-4 lg:right-4 z-25 pointer-events-none flex flex-col items-end max-w-[calc(100vw-1.25rem)] lg:max-w-[330px]">
              <div
                className="pointer-events-auto w-full rounded-xl border border-sky-400/35 shadow-2xl overflow-hidden"
                style={{ backgroundColor: 'rgba(11, 16, 26, 0.93)' }}
              >
                <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0e1524]">
                  <div className="flex items-center gap-2 min-w-0">
                    <GraduationCap className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="text-xs font-bold text-white truncate">
                      Painel do Professor
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (hud.phase === 'driving') engineRef.current?.togglePause();
                        setShowTeacherModal(true);
                      }}
                      title="Editar estações da aula"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/16 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Wrench className="w-3 h-3 text-sky-300" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeacherToolbarOpen((v) => !v)}
                      aria-label={teacherToolbarOpen ? 'Minimizar painel do professor' : 'Expandir painel do professor'}
                      className="p-1 rounded-md bg-white/8 hover:bg-white/16 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      {teacherToolbarOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {teacherToolbarOpen && (
                  <div className="p-3 space-y-3">
                    {/* Direct 4-Angle Teaching Camera Switcher (Atrás, Aérea, 360°, Interior) */}
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Câmara de Demonstração
                      </div>
                      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#080c14] border border-white/10">
                        {(
                          [
                            { id: 'chase', label: 'Atrás' },
                            { id: 'aerial', label: 'Aérea' },
                            { id: 'orbit', label: '360°' },
                            { id: 'cockpit', label: 'Interior' },
                          ] as const
                        ).map((cam) => (
                          <button
                            key={cam.id}
                            type="button"
                            onClick={() => engineRef.current?.setCameraMode(cam.id)}
                            className={`py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              hud.cameraMode === cam.id
                                ? 'bg-sky-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {cam.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Station Quick-Jump Buttons */}
                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Saltar para Manobra ({builtTeacherData.stations.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                        {builtTeacherData.stations.map((st, idx) => (
                          <button
                            key={st.uid}
                            type="button"
                            onClick={() => {
                              setActiveTeacherStationIdx(idx);
                              engineRef.current?.teleportToRoadZ(st.approachZ);
                              engineRef.current?.setCameraMode(st.recommendedCamera);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              activeTeacherStationIdx === idx
                                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                : 'bg-white/6 hover:bg-white/12 border-white/10 text-slate-200'
                            }`}
                          >
                            <Navigation className="w-3 h-3 text-sky-400" />
                            {st.index}. {st.title.replace(/ #\d+$/, '')}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Active Station Teaching Goal */}
                    {activeTeacherStationIdx !== null &&
                      builtTeacherData.stations[activeTeacherStationIdx] && (
                        <div className="p-2.5 rounded-lg bg-sky-500/[0.08] border border-sky-400/25 text-[11px] text-sky-100 leading-relaxed">
                          <span className="font-bold text-sky-300">Objetivo: </span>
                          {builtTeacherData.stations[activeTeacherStationIdx].teachingGoal}
                        </div>
                      )}

                    {/* Launch Instant 3D Replay of the maneuver */}
                    <button
                      type="button"
                      disabled={!replaySnap.hasFrames && hud.elapsedSec < 0.2}
                      onClick={() => {
                        const eng = engineRef.current;
                        if (!eng) return;
                        if (hud.phase === 'driving') eng.togglePause();
                        setReplayReturnLabel('Voltar à Aula Prática');
                        eng.enterReplay(undefined, 'paused');
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Rever Manobra em Replay 3D
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DESKTOP Top-Right Co-Pilot Stack: Modern Instructor Card + Transient Rule Toasts (lg+ only; zero road obstruction, zero overlap) */}
          {!hud.policeArrest && !hud.policeFine && (
            <div
              className={`hidden lg:flex absolute z-25 flex-col gap-2.5 pointer-events-none w-full ${
                teacherLessonActive || hud.parkingAssist
                  ? 'top-[88px] left-1/2 -translate-x-1/2 items-center max-w-[385px] xl:max-w-[420px] px-3'
                  : 'top-4 right-4 items-end max-w-[356px] xl:max-w-[380px]'
              }`}
            >
              {instructorEnabled && !teacherLessonActive && !hud.parkingAssist && (
                <InstructorAvatarCard
                  message={instructorMsg}
                  history={instructorHistory}
                  voiceEnabled={instructorVoice && !muted}
                  isSpeaking={instructorSpeaking}
                  voiceError={instructorVoiceError}
                  defensiveRating={defensiveRating}
                  stopText={activeCountry.stopText}
                  onToggleVoice={handleToggleInstructorVoice}
                  onHide={() => handleToggleInstructor(false)}
                />
              )}
              {hud.inStopZone && (
                <div
                  className="w-full px-4 py-2.5 rounded-lg border border-rose-400/50 text-center shadow-lg"
                  style={{ backgroundColor: 'rgba(28, 12, 16, 0.92)' }}
                >
                  <div className="text-xs font-semibold text-rose-200">
                    Zona {activeCountry.stopText} — Imobilize
                    totalmente o veículo antes da linha
                  </div>
                  <div className="w-full h-1.5 bg-white/15 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-75"
                      style={{ width: `${Math.round(hud.stopHoldProgress * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {hud.inRoundaboutZone && !hud.inStopZone && (
                <div
                  className="w-full px-4 py-2.5 rounded-lg border border-sky-400/55 text-center shadow-lg"
                  style={{ backgroundColor: 'rgba(11, 24, 42, 0.92)' }}
                >
                  <div className="text-xs font-semibold text-sky-200">
                    Rotunda — Ceda passagem, não pare no
                    interior e saia com pisca direito (E)
                  </div>
                </div>
              )}

              {hud.inFinishZone && !hud.inStopZone && !hud.inRoundaboutZone && (
                <div
                  className="w-full px-4 py-2.5 rounded-lg border border-sky-400/50 text-center shadow-lg"
                  style={{ backgroundColor: 'rgba(11, 22, 38, 0.92)' }}
                >
                  <div className="text-xs font-semibold text-sky-200">
                    Meta de Exame à direita — Ligue o pisca direito (E) e pare na baía azul P
                  </div>
                </div>
              )}

              {hud.latestEvent && (
                <div
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg border shadow-xl ${
                    hud.latestEvent.severity === 'compliant'
                      ? 'border-emerald-400/45'
                      : hud.latestEvent.severity === 'very_grave'
                        ? 'border-rose-500/80'
                        : hud.latestEvent.severity === 'grave'
                          ? 'border-rose-400/60'
                          : 'border-amber-400/50'
                  }`}
                  style={{
                    backgroundColor:
                      hud.latestEvent.severity === 'compliant'
                        ? 'rgba(10, 28, 22, 0.93)'
                        : hud.latestEvent.severity === 'very_grave'
                          ? 'rgba(46, 10, 18, 0.96)'
                          : hud.latestEvent.severity === 'grave'
                            ? 'rgba(34, 12, 18, 0.94)'
                            : 'rgba(30, 22, 10, 0.93)',
                  }}
                >
                  <div className="shrink-0">
                    {hud.latestEvent.severity === 'compliant' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : isCriticalEvent ? (
                      <XCircle className="w-5 h-5 text-rose-400" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      {hud.latestEvent.title}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {hud.latestEvent.detail}
                    </div>
                    {hud.latestEvent.sanctionNote && (
                      <div className="text-[10px] text-rose-300/95 truncate mt-0.5">
                        {hud.latestEvent.sanctionNote}
                      </div>
                    )}
                  </div>
                  <div
                    className={`shrink-0 font-mono-num text-xs font-bold ${
                      hud.latestEvent.pointsDelta > 0 ? 'text-emerald-400' : 'text-rose-300'
                    }`}
                  >
                    {hud.latestEvent.pointsDelta > 0
                      ? `+${hud.latestEvent.pointsDelta}`
                      : hud.latestEvent.pointsDelta}{' '}
                    pts
                  </div>
                </div>
              )}
              {/* Post-Fine Safe Road Re-Entry Status Banner */}
              {hud.postFineGraceActive && (
                <div
                  className="mt-2 px-3 py-1.5 rounded-lg border border-emerald-400/50 text-xs font-medium text-emerald-200 flex items-center gap-2 shadow-lg"
                  style={{ backgroundColor: 'rgba(6, 78, 59, 0.88)' }}
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Regresse com segurança à sua via · Margem pós-multa ativa</span>
                </div>
              )}
            </div>
          )}

          {/* LIVE REVERSE REAR-VIEW CAMERA FRAME (Only when mirrors HUD is off so there's zero duplication) */}
          {hud.isReversing &&
            hud.mirrorHudMode === 'off' &&
            hud.cameraMode !== 'cockpit' &&
            !hud.policeArrest &&
            !hud.policeFine &&
            (() => {
              const rect = computeReversePipRect(viewportSize.w, viewportSize.h);
              return (
                <div
                  className="fixed z-20 pointer-events-none rounded-lg border-2 border-sky-400/85 shadow-2xl overflow-hidden"
                  style={{
                    left: `${rect.x}px`,
                    top: `${rect.top}px`,
                    width: `${rect.width}px`,
                    height: `${rect.height}px`,
                  }}
                >
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between px-2 py-0.5 bg-slate-950/75 text-[9.5px] lg:text-[10px] font-semibold text-sky-200 tracking-wide">
                    <span className="lg:hidden">RETROVISOR · R</span>
                    <span className="hidden lg:inline">RETROVISOR · MARCHA-ATRÁS (R)</span>
                    <span className="font-mono-num text-emerald-300">LIVE</span>
                  </div>
                  {/* Automotive reverse parking distance guide lines */}
                  <div className="absolute inset-x-5 lg:inset-x-6 bottom-1.5 h-3.5 lg:h-4 border-x-2 border-b border-amber-400/65 rounded-b-sm" />
                  <div className="absolute inset-x-10 lg:inset-x-12 bottom-3 lg:bottom-3.5 h-2.5 lg:h-3 border-x border-t border-emerald-400/55" />
                </div>
              );
            })()}

          {/* LIVE AUTOMOTIVE MIRRORS HUD (Left Wing · Center Rearview · Right Wing — Tap any mirror to zoom!) */}
          {hud.mirrorHudMode !== 'off' &&
            !hud.policeArrest &&
            !hud.policeFine &&
            (() => {
              const rects = computeMirrorHudRects(
                viewportSize.w,
                viewportSize.h,
                hud.mirrorHudMode
              );
              const activeFocusedRect =
                hud.mirrorHudMode === 'left'
                  ? rects.left
                  : hud.mirrorHudMode === 'right'
                    ? rects.right
                    : hud.mirrorHudMode === 'center'
                      ? rects.center
                      : null;

              const leftAlert = hud.blindSpotLeft;
              const rightAlert = hud.blindSpotRight;
              const leftBlinkActive = (hud.blinkerLeft || hud.hazardLights) && hud.blinkerPulseOn;
              const rightBlinkActive = (hud.blinkerRight || hud.hazardLights) && hud.blinkerPulseOn;

              return (
                <>
                  {/* LEFT EXTERIOR WING MIRROR */}
                  {rects.left && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        engineRef.current?.setMirrorHudMode(
                          hud.mirrorHudMode === 'left' ? 'all' : 'left'
                        );
                      }}
                      title={
                        hud.mirrorHudMode === 'left'
                          ? 'Voltar aos 3 espelhos'
                          : 'Ampliar espelho esquerdo para manobra'
                      }
                      aria-label="Espelho retrovisor esquerdo"
                      className={`fixed z-20 pointer-events-auto cursor-pointer overflow-hidden rounded-tl-[18px] rounded-bl-xl rounded-tr-lg rounded-br-lg border-[3px] shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-colors ${
                        leftBlinkActive
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                          : leftAlert
                            ? 'border-amber-500/95 shadow-[0_0_14px_rgba(245,158,11,0.6)]'
                            : 'border-slate-800 ring-1 ring-white/25'
                      }`}
                      style={{
                        left: `${rects.left.x}px`,
                        top: `${rects.left.top}px`,
                        width: `${rects.left.width}px`,
                        height: `${rects.left.height}px`,
                      }}
                    >
                      {/* Subtle specular glass reflection streak */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-white/20 to-transparent pointer-events-none"
                      />
                      {/* Blind-spot amber warning icon in outer top-left corner */}
                      {leftAlert && (
                        <div className="absolute top-1 left-1 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-extrabold shadow">
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          <span>Â.MORTO</span>
                        </div>
                      )}
                      {/* Bottom label */}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-1.5 py-0.5 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent text-[9px] font-bold text-slate-100">
                        <span className="flex items-center gap-1">
                          <ArrowLeft
                            className={`w-2.5 h-2.5 ${
                              leftBlinkActive ? 'text-amber-300' : 'text-sky-300'
                            }`}
                          />
                          ESQ
                        </span>
                        <span className="text-[8px] font-semibold text-slate-300/90">
                          {hud.mirrorHudMode === 'left' ? 'ZOOM' : 'TOCAR'}
                        </span>
                      </div>
                    </button>
                  )}

                  {/* CENTER INTERIOR REARVIEW MIRROR */}
                  {rects.center && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        engineRef.current?.setMirrorHudMode(
                          hud.mirrorHudMode === 'center' ? 'all' : 'center'
                        );
                      }}
                      title={
                        hud.mirrorHudMode === 'center'
                          ? 'Voltar aos 3 espelhos'
                          : 'Ampliar retrovisor central'
                      }
                      aria-label="Espelho retrovisor central"
                      className={`fixed z-20 pointer-events-auto cursor-pointer overflow-hidden rounded-xl border-[3px] shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-colors ${
                        hud.isReversing
                          ? 'border-sky-400 shadow-[0_0_16px_rgba(56,189,248,0.65)]'
                          : 'border-slate-800 ring-1 ring-white/25'
                      }`}
                      style={{
                        left: `${rects.center.x}px`,
                        top: `${rects.center.top}px`,
                        width: `${rects.center.width}px`,
                        height: `${rects.center.height}px`,
                      }}
                    >
                      {/* Realistic top windshield mount notch + subtle glass sheen */}
                      <div
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-1.5 rounded-b-md bg-slate-900/90 pointer-events-none"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-2.5 bg-gradient-to-b from-white/18 to-transparent pointer-events-none"
                      />
                      {/* Reverse guide lines when reversing with mirrors open */}
                      {hud.isReversing && (
                        <>
                          <div className="absolute inset-x-6 bottom-1.5 h-3.5 border-x-2 border-b border-amber-400/70 rounded-b-sm pointer-events-none" />
                          <div className="absolute inset-x-11 bottom-3 h-2.5 border-x border-t border-emerald-400/60 pointer-events-none" />
                        </>
                      )}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-2 py-0.5 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent text-[9px] font-bold text-slate-100">
                        <span className={hud.isReversing ? 'text-sky-300' : 'text-slate-100'}>
                          {hud.isReversing ? 'MARCHA-ATRÁS · R' : 'RETROVISOR'}
                        </span>
                        <span className="text-[8px] font-semibold text-emerald-300">LIVE</span>
                      </div>
                    </button>
                  )}

                  {/* RIGHT EXTERIOR WING MIRROR */}
                  {rects.right && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        engineRef.current?.setMirrorHudMode(
                          hud.mirrorHudMode === 'right' ? 'all' : 'right'
                        );
                      }}
                      title={
                        hud.mirrorHudMode === 'right'
                          ? 'Voltar aos 3 espelhos'
                          : 'Ampliar espelho direito para manobra'
                      }
                      aria-label="Espelho retrovisor direito"
                      className={`fixed z-20 pointer-events-auto cursor-pointer overflow-hidden rounded-tr-[18px] rounded-br-xl rounded-tl-lg rounded-bl-lg border-[3px] shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-colors ${
                        rightBlinkActive
                          ? 'border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                          : rightAlert
                            ? 'border-amber-500/95 shadow-[0_0_14px_rgba(245,158,11,0.6)]'
                            : 'border-slate-800 ring-1 ring-white/25'
                      }`}
                      style={{
                        left: `${rects.right.x}px`,
                        top: `${rects.right.top}px`,
                        width: `${rects.right.width}px`,
                        height: `${rects.right.height}px`,
                      }}
                    >
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-white/20 to-transparent pointer-events-none"
                      />
                      {rightAlert && (
                        <div className="absolute top-1 right-1 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-extrabold shadow">
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          <span>Â.MORTO</span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-1.5 py-0.5 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent text-[9px] font-bold text-slate-100">
                        <span className="text-[8px] font-semibold text-slate-300/90">
                          {hud.mirrorHudMode === 'right' ? 'ZOOM' : 'TOCAR'}
                        </span>
                        <span className="flex items-center gap-1">
                          DIR
                          <ArrowRight
                            className={`w-2.5 h-2.5 ${
                              rightBlinkActive ? 'text-amber-300' : 'text-sky-300'
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  )}

                  {/* FLOATING QUICK-SWITCH PILL DIRECTLY BELOW FOCUSED MIRROR (ESQ · CENTRO · DIR · 3x · ✕) */}
                  {activeFocusedRect && (
                    <div
                      className="fixed z-20 pointer-events-auto flex items-center gap-1.5 -translate-x-1/2"
                      style={{
                        left: `${activeFocusedRect.x + activeFocusedRect.width / 2}px`,
                        top: `${activeFocusedRect.top + activeFocusedRect.height + 8}px`,
                      }}
                    >
                      {(
                        [
                          { id: 'left', label: 'ESQ' },
                          { id: 'center', label: 'CENTRO' },
                          { id: 'right', label: 'DIR' },
                          { id: 'all', label: '3 ESP.' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            engineRef.current?.setMirrorHudMode(opt.id);
                          }}
                          className={`px-2.5 py-1 rounded-full border-2 text-[10px] font-extrabold tracking-wide transition-all cursor-pointer drop-shadow-[0_3px_8px_rgba(0,0,0,0.75)] ${
                            hud.mirrorHudMode === opt.id
                              ? 'bg-sky-500 border-sky-200 text-slate-950'
                              : 'bg-slate-950/90 border-white/25 text-white hover:bg-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          engineRef.current?.setMirrorHudMode('off');
                        }}
                        aria-label="Fechar espelhos"
                        className="w-7 h-7 rounded-full bg-slate-950/90 hover:bg-rose-600 border-2 border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer drop-shadow-[0_3px_8px_rgba(0,0,0,0.75)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </>
              );
            })()}

          {/* DESKTOP Fallback Dock for Instructor when Teacher Toolbar or Parking Assist occupies Top-Right */}
          {instructorEnabled &&
            (teacherLessonActive || hud.parkingAssist) &&
            !hud.policeArrest &&
            !hud.policeFine && (
              <div className="hidden lg:block fixed top-[154px] left-4 z-25 w-[336px] pointer-events-none">
                <InstructorAvatarCard
                  message={instructorMsg}
                  history={instructorHistory}
                  voiceEnabled={instructorVoice && !muted}
                  isSpeaking={instructorSpeaking}
                  voiceError={instructorVoiceError}
                  defensiveRating={defensiveRating}
                  stopText={activeCountry.stopText}
                  onToggleVoice={handleToggleInstructorVoice}
                  onHide={() => handleToggleInstructor(false)}
                />
              </div>
            )}

          {/* DESKTOP Assistente de Estacionamento Sidebar (lg+ only; mobile uses compact Row 2 card) */}
          {hud.parkingAssist && !hud.policeArrest && !hud.policeFine && (
            <div className="hidden lg:block">
              <ParkingAssistantHud
                assist={hud.parkingAssist}
                topOffsetClass={hud.cameraMode === 'chase' ? 'top-4' : 'top-40'}
                onToggleGuides={handleToggleParkingAssist}
              />
            </div>
          )}

          {/* DESKTOP Engine Stall / Wet Grip Alert (lg+ only; mobile uses unified Row 2 banner) */}
          {(hud.engineStalled || hud.tireSlip > 0.36) && !hud.policeArrest && !hud.policeFine && (
            <div className="hidden lg:block fixed top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
              {hud.engineStalled ? (
                <div
                  className="flex items-center gap-3 px-4 py-2 rounded-xl border border-amber-400/60 text-amber-100 text-xs font-semibold shadow-xl"
                  style={{ backgroundColor: 'rgba(15, 23, 42, 0.94)' }}
                >
                  <Power className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Motor desligado — Prima Embreagem (Shift) + I ou clique para ligar</span>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startEngineIgnition()}
                    className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Ligar Motor
                  </button>
                </div>
              ) : (
                <div
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-sky-400/50 text-sky-100 text-xs font-medium shadow-xl"
                  style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
                >
                  <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    Pista escorregadia · Aderência {Math.round(hud.gripFactor * 100)}% — Reduza a
                    velocidade
                  </span>
                </div>
              )}
            </div>
          )}

          {/* ON-SCREEN VISUAL DRIVING CONTROLS (Hidden cleanly during Police Arrest/Fine Cinematics) */}
          {showVisualControls && !hud.policeArrest && !hud.policeFine && (
            <VisualDrivingControls
              throttle={hud.throttle}
              brake={hud.brake}
              clutchLevel={hud.clutchLevel}
              steeringAngle={hud.steeringAngle}
              blinkerLeft={hud.blinkerLeft}
              blinkerRight={hud.blinkerRight}
              blinkerPulseOn={hud.blinkerPulseOn}
              headlightMode={hud.headlightMode}
              hazardLights={hud.hazardLights}
              mandatoryLightsActive={hud.mandatoryLightsActive}
              mirrorHudMode={hud.mirrorHudMode}
              blindSpotLeft={hud.blindSpotLeft}
              blindSpotRight={hud.blindSpotRight}
              transmissionMode={hud.transmissionMode}
              gear={hud.gear}
              engineStalled={hud.engineStalled}
              shiftHint={hud.shiftHint}
              steeringStyle={steeringStyle}
              onToggleLeftBlinker={() => engineRef.current?.toggleLeftBlinker()}
              onToggleRightBlinker={() => engineRef.current?.toggleRightBlinker()}
              onCycleHeadlights={() => engineRef.current?.cycleHeadlights()}
              onToggleHazardLights={() => engineRef.current?.toggleHazardLights()}
              onToggleMirrors={() => engineRef.current?.toggleMirrorsHud()}
              onShiftUp={() => engineRef.current?.shiftGearUp()}
              onShiftDown={() => engineRef.current?.shiftGearDown()}
              onStartEngine={() => engineRef.current?.startEngineIgnition()}
              onAnalogSteer={(val) => engineRef.current?.setAnalogSteer(val)}
              onControlChange={(ctrl, active) => engineRef.current?.setTouchControl(ctrl, active)}
            />
          )}

          {/* DESKTOP BOTTOM-CENTER INSTRUMENT & UTILITY DOCK (Hidden on < lg so mobile center road stays 100% open!) */}
          <div className="hidden lg:flex fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex-col items-center max-w-[min(680px,calc(100vw-540px))] w-full pointer-events-none">
            {/* Collapse / Expand Handle */}
            <button
              onClick={() => setDockCollapsed((v) => !v)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg border border-b-0 border-white/12 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
              style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Mostrar Painel ({hud.speedKmh} km/h)
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Ocultar Painel
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div
                className="pointer-events-auto w-full rounded-xl border border-white/12 shadow-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                style={{ backgroundColor: 'rgba(11, 15, 23, 0.90)' }}
              >
                {/* Left Section: Hazards (X), Headlights (L), Horn (B) (+ Q/E if visual controls hidden) */}
                <div className="flex items-center gap-1.5">
                  {!showVisualControls && (
                    <>
                      <button
                        onClick={() => engineRef.current?.toggleLeftBlinker()}
                        title="Pisca Esquerdo (Tecla Q)"
                        className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          hud.blinkerLeft && hud.blinkerPulseOn
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : hud.blinkerLeft
                              ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="font-mono-num">Q</span>
                      </button>

                      <button
                        onClick={() => engineRef.current?.toggleRightBlinker()}
                        title="Pisca Direito (Tecla E)"
                        className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          hud.blinkerRight && hud.blinkerPulseOn
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : hud.blinkerRight
                              ? 'bg-amber-500/25 text-amber-300 border-amber-400/50'
                              : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                        }`}
                      >
                        <span className="font-mono-num">E</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => engineRef.current?.toggleHazardLights()}
                    title="4 Piscas de Perigo (Tecla X)"
                    aria-label="4 Piscas de Perigo"
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      hud.hazardLights && hud.blinkerPulseOn
                        ? 'bg-rose-500 text-white border-rose-400'
                        : hud.hazardLights
                          ? 'bg-rose-500/25 text-rose-300 border-rose-400/50'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span className="font-mono-num">X</span>
                  </button>

                  <button
                    onClick={() => engineRef.current?.cycleHeadlights()}
                    title="Alternar Luzes: Desligado / Médios / Máximos (Tecla L)"
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      hud.headlightMode === 'dipped'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                        : hud.headlightMode === 'high'
                          ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                          : hud.mandatoryLightsActive
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{HEADLIGHT_LABELS[hud.headlightMode]}</span>
                    <span className="font-mono-num opacity-75">L</span>
                  </button>

                  <button
                    onClick={() => engineRef.current?.toggleMirrorsHud()}
                    title="Mostrar / ocultar retrovisor e espelhos laterais (Tecla K)"
                    aria-pressed={hud.mirrorHudMode !== 'off'}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      hud.mirrorHudMode !== 'off'
                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                        : hud.blindSpotLeft || hud.blindSpotRight
                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <svg
                      viewBox="0 0 26 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    >
                      <path d="M5.2 6.8C5.2 4.9 7.1 3.5 9.8 3.5h8.2c2.1 0 3.6 1.4 3.6 3.5v4.9c0 2.1-1.5 3.6-3.6 3.6H9.4c-2.4 0-4.2-1.5-4.2-3.7V6.8Z" />
                      <path d="M9.6 15.5 7.4 20.2h4.2l1.6-4.7" />
                      <line x1="9.2" y1="6.4" x2="12.2" y2="12.2" />
                    </svg>
                    <span className="hidden sm:inline">Espelhos</span>
                    <span className="font-mono-num opacity-75">K</span>
                  </button>

                  <button
                    onPointerDown={() => engineRef.current?.triggerHorn(true)}
                    onPointerUp={() => engineRef.current?.triggerHorn(false)}
                    onPointerLeave={() => engineRef.current?.triggerHorn(false)}
                    title={
                      hud.noHornActive
                        ? 'Buzina (Tecla B) — Proibida nesta zona'
                        : 'Buzina (Tecla B)'
                    }
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      hud.noHornActive
                        ? 'bg-rose-500/15 border-rose-400/40 text-rose-300 hover:bg-rose-500/25'
                        : 'bg-white/5 hover:bg-white/12 border-white/10 text-slate-300 hover:text-white'
                    }`}
                    aria-label="Buzina"
                  >
                    <Megaphone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      engineRef.current?.cycleWeatherMode();
                      setWeatherMode((prev) =>
                        prev === 'clear' ? 'rain' : prev === 'rain' ? 'storm' : 'clear',
                      );
                    }}
                    title={`Alternar Clima (${WEATHER_LABELS[hud.weatherMode]} · Tecla R)`}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      hud.weatherMode === 'storm'
                        ? 'bg-indigo-500/25 text-indigo-200 border-indigo-400/60'
                        : hud.weatherMode === 'rain'
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {hud.weatherMode === 'storm' ? (
                      <CloudLightning className="w-3.5 h-3.5" />
                    ) : hud.weatherMode === 'rain' ? (
                      <CloudRain className="w-3.5 h-3.5" />
                    ) : (
                      <Sun className="w-3.5 h-3.5" />
                    )}
                    <span className="font-mono-num opacity-75">R</span>
                  </button>

                  <button
                    onClick={() => engineRef.current?.cycleWiperMode()}
                    title={`Limpa-Vidros (${WIPER_LABELS[hud.wiperMode]} · Tecla V)`}
                    className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      hud.wiperMode !== 'off'
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span className="font-mono-num opacity-75">V</span>
                  </button>
                </div>

                {/* Center Section: Digital Instrument Cluster (Gear/Mode, Speed, Real RPM) */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const next = hud.transmissionMode === 'automatic' ? 'manual' : 'automatic';
                      handleSelectTransmission(next);
                    }}
                    title={`Caixa ${hud.transmissionMode === 'manual' ? 'Manual (5+R)' : 'Automática'} — Clique ou prima M para alternar`}
                    className={`text-center min-w-[44px] px-1.5 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                      hud.engineStalled
                        ? 'bg-amber-500/20 border-amber-400/60'
                        : hud.transmissionMode === 'manual'
                          ? 'bg-amber-500/12 border-amber-400/40 hover:bg-amber-500/20'
                          : 'bg-white/5 border-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-[9px] text-slate-400 leading-none">
                      {hud.transmissionMode === 'manual' ? 'MAN·M' : 'AUT·M'}
                    </div>
                    <div className="font-display text-base font-bold text-sky-400 tabular-nums mt-0.5 flex items-center justify-center gap-0.5">
                      <span>{hud.gear}</span>
                      {hud.shiftHint === 'up' && (
                        <span className="text-[10px] text-emerald-400">▲</span>
                      )}
                      {hud.shiftHint === 'down' && (
                        <span className="text-[10px] text-amber-400">▼</span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-baseline gap-1 min-w-[82px] justify-center">
                    <span
                      className={`font-display text-3xl font-bold tabular-nums leading-none ${
                        hud.isSpeeding ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      {hud.speedKmh}
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">km/h</span>
                  </div>

                  <div className="hidden xl:flex flex-col gap-1 w-24">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono-num">
                      <span>{hud.rpm} rpm</span>
                      <span
                        className={hud.isSpeeding ? 'text-rose-400 font-semibold' : 'text-slate-300'}
                      >
                        {hud.activeSpeedLimit}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/10 rounded-sm overflow-hidden">
                      <div
                        className={`h-full transition-all duration-75 ${
                          hud.rpmRatio > 0.85 ? 'bg-rose-500' : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Right Section: Visual Controls toggle, Instructor, Camera, Audio, Guide, Pause, Reset */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setShowVisualControls((v) => !v)}
                    title={
                      showVisualControls
                        ? 'Ocultar pedais e piscas no ecrã'
                        : 'Mostrar pedais e piscas no ecrã'
                    }
                    aria-label={
                      showVisualControls
                        ? 'Ocultar pedais e piscas no ecrã'
                        : 'Mostrar pedais e piscas no ecrã'
                    }
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      showVisualControls
                        ? 'bg-sky-500/18 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Gamepad2 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleToggleParkingAssist}
                    title={
                      parkingAssistEnabled
                        ? 'Desativar Assistente de Estacionamento (trajetórias no chão)'
                        : 'Ativar Assistente de Estacionamento (trajetórias no chão)'
                    }
                    aria-label="Alternar Assistente de Estacionamento"
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      parkingAssistEnabled
                        ? 'bg-sky-500/18 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <ParkingSquare className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleToggleInstructor()}
                    title={
                      instructorEnabled
                        ? 'Desativar Instrutor Virtual'
                        : 'Ativar Instrutor Virtual'
                    }
                    aria-label="Alternar Instrutor Virtual"
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      instructorEnabled
                        ? 'bg-sky-500/18 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <UserCheck className="w-4 h-4" />
                  </button>

                  <button
                    onClick={handleTogglePoliceMode}
                    title={
                      policeModeEnabled
                        ? 'Desativar Agentes Policiais (Fiscalização 3D)'
                        : 'Ativar Agentes Policiais (Fiscalização 3D)'
                    }
                    aria-label="Alternar Agentes Policiais"
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      policeModeEnabled
                        ? 'bg-blue-500/22 border-blue-400/55 text-blue-200 hover:bg-blue-500/30'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/12'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => engineRef.current?.cycleCameraMode()}
                    title={`Alternar Câmara (${CAMERA_LABELS[hud.cameraMode]} · Tecla C)`}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5 text-sky-400" />
                    <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
                  </button>

                  <button
                    onClick={handleToggleMute}
                    title={muted ? 'Ativar Som' : 'Silenciar'}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    aria-label={muted ? 'Ativar som' : 'Silenciar som'}
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <button
                    onClick={() => {
                      if (hud.phase === 'driving') engineRef.current?.togglePause();
                      setShowSignGuide(true);
                    }}
                    title={`Manual de Sinais (${activeCountry.name})`}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    aria-label="Manual de Sinais"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      const eng = engineRef.current;
                      if (!eng) return;
                      if (hud.phase === 'driving') eng.togglePause();
                      setReplayReturnLabel('Voltar à Condução');
                      eng.enterReplay(undefined, 'paused');
                    }}
                    disabled={!replaySnap.hasFrames && hud.elapsedSec < 0.2}
                    title="Rever Replay 3D dos Erros"
                    aria-label="Rever Replay 3D dos Erros"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 disabled:opacity-40 border border-white/10 text-sky-300 hover:text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Film className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => engineRef.current?.togglePause()}
                    title="Pausa (Tecla P)"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    aria-label={hud.phase === 'paused' ? 'Retomar' : 'Pausa'}
                  >
                    {hud.phase === 'paused' ? (
                      <Play className="w-4 h-4" />
                    ) : (
                      <Pause className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    onClick={handleStart}
                    title="Reiniciar Percurso"
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                    aria-label="Reiniciar percurso"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* 3D INTERACTIVE REPLAY & ERROR CORRECTION HUD */}
      {hud.phase === 'replay' && (
        <ReplayHudOverlay
          replay={replaySnap}
          events={hud.events}
          country={activeCountry}
          routeName={activeRoute.name}
          returnLabel={replayReturnLabel}
          isSpeaking={instructorSpeaking}
          defaultAutoVoice={!muted && instructorVoice}
          onSpeakCoaching={(text, mood) =>
            instructorRef.current?.speakReplayCoaching(text, activeCountry.speechLang, mood)
          }
          onStopCoaching={() => instructorRef.current?.stopSpeech()}
          onTogglePlay={() => engineRef.current?.toggleReplayPlaying()}
          onSeek={(t) => engineRef.current?.seekReplay(t)}
          onJumpToError={(eventId, leadInSec, camera?: ReplayCameraPreset) =>
            engineRef.current?.jumpToReplayError(eventId, leadInSec, camera)
          }
          onSetSpeed={(rate) => engineRef.current?.setReplaySpeed(rate)}
          onSetCamera={(preset) => engineRef.current?.setReplayCameraPreset(preset)}
          onToggleAutoPause={(enabled) => engineRef.current?.setReplayAutoPauseOnErrors(enabled)}
          freeCamMode={hud.freeCamMode}
          onToggleFreeCamMode={() =>
            engineRef.current?.setFreeCameraGestureMode(
              hud.freeCamMode === 'rotate' ? 'pan' : 'rotate'
            )
          }
          onZoomFreeCam={(factor) => engineRef.current?.zoomFreeCamera(factor)}
          onRecenterFreeCam={() => engineRef.current?.recenterFreeCamera()}
          onExit={() => {
            instructorRef.current?.stopSpeech();
            engineRef.current?.exitReplay('return');
          }}
        />
      )}

      {/* GTA-STYLE POLICE ARREST / GAME OVER & HIGHWAY CODE TRAFFIC FINE OVERLAY */}
      {(hud.policeArrest || hud.policeFine) && (
        <PoliceOverlay
          fine={hud.policeFine}
          arrest={hud.policeArrest}
          canReplay={replaySnap.hasFrames || hud.elapsedSec > 0.2}
          onOpenReplay={(focusEventId) => {
            setReplayReturnLabel('Voltar ao Relatório');
            engineRef.current?.enterReplay(focusEventId, 'finished');
          }}
          onDismissFine={() => engineRef.current?.dismissPoliceFine()}
          onRestart={handleStart}
          onReturnMenu={handleReturnToMenu}
        />
      )}

      {/* PAUSE OVERLAY: Standard Pause Modal OR Full-Screen Cardless 360° Free-Explore 3D View */}
      {hud.phase === 'paused' &&
        !showSignGuide &&
        !countryModalTab &&
        !showTeacherModal &&
        !showChallengeModal &&
        !leaderboardModalTab &&
        (hud.pauseFreeCamera ? (
          <div className="fixed inset-0 z-30 pointer-events-none">
            {/* Subtle top & bottom gradient scrims for crisp legibility without hiding the 3D scene */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/60 to-transparent pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/65 to-transparent pointer-events-none"
            />

            {/* Top Floating Bar: Back to Pause Menu + Title + Direct Resume Driving */}
            <div className="absolute top-[max(0.65rem,env(safe-area-inset-top))] inset-x-3 sm:inset-x-5 flex items-center justify-between gap-2 pointer-events-none">
              <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    engineRef.current?.setPauseFreeCamera(false);
                  }}
                  title="Voltar ao Menu de Pausa (Esc)"
                  aria-label="Voltar ao Menu de Pausa"
                  className="pointer-events-auto h-11 w-11 sm:w-auto sm:px-3.5 sm:gap-1.5 rounded-full border-2 border-white/25 bg-slate-950/88 hover:bg-slate-900 text-white text-xs font-bold flex items-center justify-center transition-all active:scale-95 cursor-pointer drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-5 h-5 shrink-0" />
                  <span className="hidden sm:inline">Menu de Pausa</span>
                </button>
                <div className="min-w-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                  <div className="text-xs sm:text-sm font-bold text-white leading-tight truncate">
                    Vista Livre 3D · 360°
                  </div>
                  <div className="text-[10.5px] sm:text-xs text-slate-200/90 leading-tight truncate">
                    {hud.freeCamMode === 'pan'
                      ? 'Arraste para percorrer a estrada · 2 dedos/scroll ampliar'
                      : 'Arraste para rodar 360° · 2 dedos/botão direito mover'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(16);
                  engineRef.current?.togglePause();
                }}
                title="Retomar Condução"
                aria-label="Retomar Condução"
                className="pointer-events-auto h-11 px-3.5 gap-1.5 rounded-full border-2 border-sky-200 bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-[0_0_18px_rgba(14,165,233,0.65)] whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>Retomar</span>
              </button>
            </div>

            {/* Bottom Floating Circular Controls: Rotate/Pan Mode · Zoom Out · Recenter on Car · Zoom In */}
            <div className="absolute bottom-[max(0.9rem,env(safe-area-inset-bottom))] inset-x-3 flex items-center justify-center gap-2.5 pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  engineRef.current?.setFreeCameraGestureMode(
                    hud.freeCamMode === 'rotate' ? 'pan' : 'rotate'
                  );
                }}
                title={
                  hud.freeCamMode === 'pan'
                    ? 'Modo atual: Percorrer Estrada (toque para Rodar 360°)'
                    : 'Modo atual: Rodar 360° (toque para Percorrer Estrada)'
                }
                aria-label="Alternar entre rodar 360° e percorrer a estrada"
                className={`pointer-events-auto h-11 px-3.5 gap-1.5 rounded-full border-2 text-xs font-bold flex items-center justify-center transition-all active:scale-95 cursor-pointer drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] ${
                  hud.freeCamMode === 'pan'
                    ? 'bg-sky-500 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(14,165,233,0.7)]'
                    : 'bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white'
                }`}
              >
                {hud.freeCamMode === 'pan' ? (
                  <>
                    <Move className="w-4 h-4 shrink-0" />
                    <span>Mover</span>
                  </>
                ) : (
                  <>
                    <Compass className="w-4 h-4 shrink-0" />
                    <span>Rodar</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  engineRef.current?.zoomFreeCamera(1.32);
                }}
                title="Afastar vista"
                aria-label="Afastar vista"
                className="pointer-events-auto w-11 h-11 rounded-full border-2 border-white/25 bg-slate-950/88 hover:bg-slate-900 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
              >
                <ZoomOut className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  engineRef.current?.recenterFreeCamera();
                }}
                title="Centrar no carro"
                aria-label="Centrar no carro"
                className="pointer-events-auto w-11 h-11 rounded-full border-2 border-amber-300/60 bg-slate-950/88 hover:bg-slate-900 text-amber-300 flex items-center justify-center transition-all active:scale-95 cursor-pointer drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
              >
                <Crosshair className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  engineRef.current?.zoomFreeCamera(0.76);
                }}
                title="Aproximar vista"
                aria-label="Aproximar vista"
                className="pointer-events-auto w-11 h-11 rounded-full border-2 border-white/25 bg-slate-950/88 hover:bg-slate-900 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)]"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-none">
            <div className="pointer-events-auto w-full max-w-xs sm:max-w-sm rounded-xl bg-[#111622]/94 border border-white/14 p-5 sm:p-6 text-center shadow-2xl">
              <div className="inline-flex items-center gap-2 mb-2">
                <CountryFlagBadge
                  colors={activeCountry.flagColors}
                  code={activeCountry.code}
                  size="sm"
                />
                <span className="text-xs font-medium text-slate-300">{activeCountry.name}</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Condução em Pausa</h2>
              <p className="text-sm text-slate-400 mt-1">
                Pontuação atual:{' '}
                <span className="font-mono-num text-white font-semibold">{hud.score} pts</span>
              </p>
              <p className="text-[11px] text-emerald-300/90 mt-1.5">
                Arraste a tela em volta para explorar em 360°
              </p>
              <div className="mt-4 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Retomar Condução
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    engineRef.current?.setPauseFreeCamera(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 font-semibold text-sm transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  Explorar Estrada em 3D (360°)
                </button>
                {replaySnap.hasFrames && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplayReturnLabel('Voltar à Condução');
                      engineRef.current?.enterReplay(undefined, 'paused');
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 font-semibold text-sm transition-colors cursor-pointer"
                  >
                    <Film className="w-4 h-4" />
                    Ver Replay 3D e Erros
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStart}
                  className="w-full py-2.5 px-4 rounded-lg bg-white/8 hover:bg-white/14 text-slate-100 font-medium text-sm transition-colors cursor-pointer"
                >
                  Reiniciar Percurso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (flutterEmbedded) {
                      emitToFlutter('request_exit', { from: 'pause_menu', score: hud.score }, flutterStudentId);
                    } else {
                      handleReturnToMenu();
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-white/8 text-slate-400 hover:text-white font-medium text-sm transition-colors cursor-pointer"
                >
                  {flutterEmbedded ? 'Voltar à Aplicação Flutter' : 'Voltar ao Menu Principal'}
                </button>
              </div>
            </div>
          </div>
        ))}

      {/* 1v1 DUEL HANDOFF / FINAL COMPARISON MODAL */}
      {hud.phase === 'finished' && activeDuel && (
        <DuelComparisonModal
          session={activeDuel}
          countryName={activeCountry.name}
          canReplay={replaySnap.hasFrames}
          rewardOutcome={lastRunReward}
          top10Saved={duelTop10State.saved}
          top10Saving={duelTop10State.saving}
          top10RankPosition={duelTop10State.rank}
          onStartPlayer2Turn={handleStartPlayer2Turn}
          onOpenReplay={() => {
            setReplayReturnLabel('Voltar ao Duelo');
            engineRef.current?.enterReplay(undefined, 'finished');
          }}
          onSaveWinnerToTop10={handleSaveDuelWinnerToTop10}
          onRematch={handleRematchDuel}
          onReturnMenu={handleReturnToMenu}
        />
      )}

      {/* OFFICIAL EXAM REPORT MODAL */}
      {hud.phase === 'finished' && !activeDuel && (
        <ExamReportModal
          hud={hud}
          routeId={selectedRoute}
          routeName={activeRoute.name}
          country={activeCountry}
          driverProfile={driverProfile}
          rewardOutcome={lastRunReward}
          onProfileChange={setDriverProfile}
          onOpenLeaderboard={() => setLeaderboardModalTab('leaderboard')}
          canReplay={replaySnap.hasFrames}
          onOpenReplay={(focusEventId) => {
            setReplayReturnLabel('Voltar ao Relatório');
            engineRef.current?.enterReplay(focusEventId, 'finished');
          }}
          onRetry={handleStart}
          onMenu={handleReturnToMenu}
        />
      )}

      {/* TEACHER PRACTICAL LESSON STUDIO MODAL */}
      {showTeacherModal && (
        <TeacherLessonModal
          country={activeCountry}
          initialLesson={teacherLesson}
          onStartLesson={handleStartTeacherLesson}
          onClose={() => setShowTeacherModal(false)}
        />
      )}

      {/* 1v1 CHALLENGE & STUDENT DUEL HUB MODAL */}
      {showChallengeModal && (
        <ChallengeHubModal
          country={activeCountry}
          routeChoices={routeChoices}
          defaultDriverName={driverProfile.driverName}
          defaultRouteId={selectedRoute}
          hasCustomTeacherRoute={teacherLesson.modules.length > 0}
          customTeacherRouteName={teacherLesson.title}
          onStartLocalDuel={handleStartLocalDuel}
          onAcceptStudentChallenge={handleAcceptStudentChallenge}
          onClose={() => setShowChallengeModal(false)}
        />
      )}

      {/* TOP 10 LEADERBOARD & DRIVER REWARDS MODAL */}
      {leaderboardModalTab && (
        <LeaderboardRewardsModal
          profile={driverProfile}
          initialTab={leaderboardModalTab}
          onProfileChange={setDriverProfile}
          onClose={() => setLeaderboardModalTab(null)}
        />
      )}

      {/* ROAD SIGNS & RULES REFERENCE MANUAL */}
      {showSignGuide && (
        <SignGuideModal country={activeCountry} onClose={() => setShowSignGuide(false)} />
      )}

      {/* CPLP COUNTRY SELECTOR & CUSTOM RULES SUBMISSION MODAL */}
      {countryModalTab && (
        <CountryRulesModal
          countries={countries}
          activeCountry={activeCountry}
          initialTab={countryModalTab}
          onSelectCountry={handleSelectCountry}
          onSaveCountry={handleSaveCountry}
          onDeleteCountry={handleDeleteCountry}
          onResetCountry={handleResetCountry}
          onClose={() => setCountryModalTab(null)}
        />
      )}
    </div>
  );
}
