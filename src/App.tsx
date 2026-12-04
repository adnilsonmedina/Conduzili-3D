import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Film,
  Gamepad2,
  Globe,
  GraduationCap,
  Lightbulb,
  Megaphone,
  Moon,
  Navigation,
  ParkingSquare,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Sunset,
  Swords,
  Trophy,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  XCircle,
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
import { TrafficWorldEngine } from './game/TrafficWorldEngine';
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
  teacher_custom: 'Aula do Professor',
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  speedKmh: 0,
  rpmRatio: 0.14,
  gear: 'N',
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

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TrafficWorldEngine | null>(null);
  const instructorRef = useRef<DrivingInstructor | null>(null);
  const instructorFloatRef = useRef<HTMLDivElement | null>(null);

  const [countries, setCountries] = useState<CountryCodeConfig[]>(() => loadCountries());
  const [activeCountryId, setActiveCountryId] = useState<string>(() => loadActiveCountryId());
  const [countryModalTab, setCountryModalTab] = useState<'select' | 'submit' | 'reference' | null>(
    null,
  );

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedRoute, setSelectedRoute] = useState<RouteId>('full_exam');
  const [sessionMode, setSessionMode] = useState<DrivingSessionMode>('exam');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('golden');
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
  const [instructorDropdownSide, setInstructorDropdownSide] = useState<'right' | 'left'>('right');
  const dropdownSideRef = useRef<'right' | 'left'>('right');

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
        onCarScreenAnchor: ({ xPct, yPct, mode }) => {
          const el = instructorFloatRef.current;
          if (!el) return;
          if (mode === 'chase') {
            const xPx = (xPct / 100) * window.innerWidth;
            const roofYPx = (yPct / 100) * window.innerHeight;
            // Lift the avatar cleanly into the upper sky so the scrollable transparent card never blocks the road
            const targetAvatarBottomY = Math.min(
              roofYPx - 134,
              Math.max(122, window.innerHeight * 0.22),
            );
            const tetherHeightPx = Math.max(
              112,
              Math.min(280, Math.round(roofYPx - targetAvatarBottomY)),
            );
            el.style.setProperty('--tether-h', `${tetherHeightPx}px`);
            el.style.transform = `translate3d(${xPx.toFixed(1)}px, ${roofYPx.toFixed(1)}px, 0) translate(-50%, -100%)`;

            const nextSide: 'right' | 'left' = xPct > 52 ? 'left' : 'right';
            if (dropdownSideRef.current !== nextSide) {
              dropdownSideRef.current = nextSide;
              setInstructorDropdownSide(nextSide);
            }
          } else {
            const xPx = teacherLessonActiveRef.current ? 56 : window.innerWidth - 68;
            const yPx = teacherLessonActiveRef.current ? 186 : 70;
            el.style.transform = `translate3d(${xPx.toFixed(1)}px, ${yPx.toFixed(1)}px, 0) translate(-50%, 0)`;
          }
        },
        onReplayUpdate: (snapshot) => {
          setReplaySnap(snapshot);
        },
      });
      engine.setCountryConfig(activeCountryRef.current);
      engine.setInstructorSeated(instructorEnabledRef.current);
      engineRef.current = engine;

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
    setTeacherLessonActive(selectedRoute === 'teacher_custom');
    prepareCoachAndEngineForStart();
    if (selectedRoute === 'teacher_custom') {
      engineRef.current?.startDrivingCustomRoute(builtTeacherData.route);
    } else {
      engineRef.current?.startDriving(selectedRoute);
    }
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
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0f17] text-slate-100">
      {/* Isolated Full-Bleed WebGL 3D Viewport */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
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

      {/* START MENU OVERLAY (Clean obsidian card over live sunlit 3D boulevard) */}
      {hud.phase === 'menu' && !webglError && (
        <div className="absolute inset-0 z-20 pointer-events-none flex items-center p-4 sm:p-7">
          <div
            className="pointer-events-auto w-full max-w-[440px] max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-white/12 shadow-2xl p-5"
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

            {/* Primary CTA + Minimal Keyboard Hint */}
            <div className="mt-4 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleStart}
                className="w-full py-3 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm sm:text-base font-bold tracking-wide transition-colors cursor-pointer"
              >
                Iniciar Condução · {activeCountry.name}
              </button>
              <div className="mt-2.5 text-center text-[11px] text-slate-400 font-mono-num">
                WASD / Setas · Q/E Piscas · L Faróis · C Câmara · Espaço Travão
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE DRIVING HUD (Unobstructed 3D Center Viewport) */}
      {(hud.phase === 'driving' || hud.phase === 'paused') && (
        <>
          {/* Top-Left Compact Telemetry & Active Road Signage Strip */}
          <div className="absolute top-4 left-4 z-20 flex flex-col gap-2.5 pointer-events-none max-w-[calc(100vw-2rem)]">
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
            <div className="fixed top-4 right-4 z-25 pointer-events-none flex flex-col items-end max-w-[330px]">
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

          {/* Top-Center Transient Rule Evaluation Toast & STOP/Finish Guidance */}
          {!hud.policeArrest && !hud.policeFine && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none w-full max-w-md px-4">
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
              {/* Live Reverse Rear-View Camera Frame Overlay (aligned cleanly with WebGL scissor feed in Chase/Hood) */}
              {hud.isReversing && hud.cameraMode !== 'cockpit' && (
                <div
                  className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none rounded-lg border-2 border-sky-400/80 shadow-2xl overflow-hidden"
                  style={{
                    top: '22px',
                    width: 'min(340px, 34vw)',
                    aspectRatio: '1 / 0.38',
                  }}
                >
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between px-2 py-0.5 bg-slate-950/75 text-[10px] font-semibold text-sky-200 tracking-wide">
                    <span>RETROVISOR · MARCHA-ATRÁS (R)</span>
                    <span className="font-mono-num text-emerald-300">LIVE</span>
                  </div>
                  {/* Automotive reverse parking distance guide lines */}
                  <div className="absolute inset-x-6 bottom-1.5 h-4 border-x-2 border-b border-amber-400/65 rounded-b-sm" />
                  <div className="absolute inset-x-12 bottom-3.5 h-3 border-x border-t border-emerald-400/55" />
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

          {/* Floating Car-Anchored Driving Instructor Avatar (Hidden cleanly during Police Cinematics) */}
          {instructorEnabled && !hud.policeArrest && !hud.policeFine && (
            <div
              ref={instructorFloatRef}
              className="fixed top-0 left-0 z-25 pointer-events-none will-change-transform"
              style={{
                transform:
                  hud.cameraMode === 'chase'
                    ? 'translate3d(50vw, 64vh, 0) translate(-50%, -100%)'
                    : 'translate3d(calc(100vw - 76px), 84px, 0) translate(-50%, 0)',
              }}
            >
              <InstructorAvatarCard
                message={instructorMsg}
                history={instructorHistory}
                voiceEnabled={instructorVoice && !muted}
                isSpeaking={instructorSpeaking}
                voiceError={instructorVoiceError}
                defensiveRating={defensiveRating}
                stopText={activeCountry.stopText}
                showTether={hud.cameraMode === 'chase'}
                dropdownSide={hud.cameraMode === 'chase' ? instructorDropdownSide : 'left'}
                onToggleVoice={handleToggleInstructorVoice}
                onHide={() => handleToggleInstructor(false)}
              />
            </div>
          )}

          {/* Assistente de Estacionamento HUD (Visible automatically when entering any parking zone) */}
          {hud.parkingAssist && !hud.policeArrest && !hud.policeFine && (
            <ParkingAssistantHud
              assist={hud.parkingAssist}
              topOffsetClass={hud.cameraMode === 'chase' ? 'top-4' : 'top-40'}
              onToggleGuides={handleToggleParkingAssist}
            />
          )}

          {/* ON-SCREEN VISUAL DRIVING CONTROLS (Hidden cleanly during Police Arrest/Fine Cinematics) */}
          {showVisualControls && !hud.policeArrest && !hud.policeFine && (
            <VisualDrivingControls
              throttle={hud.throttle}
              brake={hud.brake}
              steeringAngle={hud.steeringAngle}
              blinkerLeft={hud.blinkerLeft}
              blinkerRight={hud.blinkerRight}
              blinkerPulseOn={hud.blinkerPulseOn}
              onToggleLeftBlinker={() => engineRef.current?.toggleLeftBlinker()}
              onToggleRightBlinker={() => engineRef.current?.toggleRightBlinker()}
              onControlChange={(ctrl, active) => engineRef.current?.setTouchControl(ctrl, active)}
            />
          )}

          {/* BOTTOM-CENTER COMPACT INSTRUMENT & UTILITY DOCK */}
          <div className="fixed bottom-3 lg:bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(640px,94vw)] w-full pointer-events-none">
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
                </div>

                {/* Center Section: Digital Instrument Cluster (Gear, Speed, RPM) */}
                <div className="flex items-center gap-3">
                  <div className="text-center min-w-[28px]">
                    <div className="text-[10px] text-slate-400 leading-none">Caixa</div>
                    <div className="font-display text-base font-bold text-sky-400 tabular-nums mt-0.5">
                      {hud.gear}
                    </div>
                  </div>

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

                  <div className="hidden xl:flex flex-col gap-1 w-20">
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>RPM</span>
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

      {/* PAUSE OVERLAY */}
      {hud.phase === 'paused' &&
        !showSignGuide &&
        !countryModalTab &&
        !showTeacherModal &&
        !showChallengeModal &&
        !leaderboardModalTab && (
          <div
            className="fixed inset-0 z-30 flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(7, 10, 16, 0.72)' }}
          >
            <div className="w-full max-w-sm rounded-xl bg-[#111622] border border-white/12 p-6 text-center shadow-2xl">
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
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  className="w-full py-2.5 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Retomar Condução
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
                  onClick={handleReturnToMenu}
                  className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-white/8 text-slate-400 hover:text-white font-medium text-sm transition-colors cursor-pointer"
                >
                  Voltar ao Menu Principal
                </button>
              </div>
            </div>
          </div>
        )}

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
