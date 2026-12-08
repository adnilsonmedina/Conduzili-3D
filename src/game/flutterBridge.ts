import type {
  CameraMode,
  CountryCodeConfig,
  DrivingSessionMode,
  HudSnapshot,
  RouteId,
  RuleEvent,
  TimeOfDay,
  TransmissionMode,
  WeatherMode,
} from './types';

export type MobileSteeringStyle = 'wheel' | 'buttons';

/**
 * Configuration payload pushed from the host Flutter app (via `window.ViaRealSim.initFromFlutter(...)`
 * or URL query parameters) so Flutter owns auth, student profile, country rules, and Supabase persistence
 * while Three.js focuses purely on the 3D driving experience.
 */
export interface FlutterInitConfig {
  embedded?: boolean;
  hideWebMenu?: boolean;
  autoStart?: boolean;
  studentId?: string;
  studentName?: string;
  sessionToken?: string;
  countryId?: string;
  /** Optional full country rule override pulled from Flutter's Supabase database */
  countryConfigOverride?: CountryCodeConfig;
  routeId?: RouteId;
  sessionMode?: DrivingSessionMode;
  timeOfDay?: TimeOfDay;
  weatherMode?: WeatherMode;
  transmissionMode?: TransmissionMode;
  steeringStyle?: MobileSteeringStyle;
  instructorEnabled?: boolean;
  policeModeEnabled?: boolean;
}

export type FlutterOutgoingEventType =
  | 'simulator_ready'
  | 'session_started'
  | 'rule_event'
  | 'hud_telemetry'
  | 'exam_finished'
  | 'request_exit';

export interface FlutterOutgoingMessage {
  source: 'viareal_3d';
  version: 1;
  type: FlutterOutgoingEventType;
  timestamp: number;
  studentId?: string;
  payload: Record<string, unknown>;
}

export interface ViaRealSimBridgeApi {
  initFromFlutter: (config: FlutterInitConfig) => void;
  startSession: (opts?: {
    routeId?: RouteId;
    sessionMode?: DrivingSessionMode;
    weatherMode?: WeatherMode;
    transmissionMode?: TransmissionMode;
  }) => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  setWeather: (mode: WeatherMode) => void;
  setTransmission: (mode: TransmissionMode) => void;
  setCamera: (mode: CameraMode) => void;
  setSteeringStyle: (style: MobileSteeringStyle) => void;
  getSnapshot: () => HudSnapshot | null;
}

declare global {
  interface Window {
    /** Standard webview_flutter JavascriptChannel named 'ViaRealFlutter' */
    ViaRealFlutter?: {
      postMessage: (jsonMessage: string) => void;
    };
    /** flutter_inappwebview handler */
    flutter_inappwebview?: {
      callHandler: (handlerName: string, ...args: unknown[]) => Promise<unknown>;
    };
    /** Exposed JS API so Flutter can command the 3D engine directly */
    ViaRealSim?: ViaRealSimBridgeApi;
  }
}

/** Parses optional URL parameters passed when Flutter opens the WebView URL */
export function parseFlutterLaunchParams(): FlutterInitConfig {
  if (typeof window === 'undefined') return {};
  const sp = new URLSearchParams(window.location.search);
  const embedded =
    sp.get('embedded') === 'flutter' ||
    sp.get('embedded') === '1' ||
    Boolean(window.ViaRealFlutter) ||
    Boolean(window.flutter_inappwebview);

  const cfg: FlutterInitConfig = {
    embedded,
    hideWebMenu: sp.get('hideMenu') === '1' || sp.get('autoStart') === '1',
    autoStart: sp.get('autoStart') === '1',
  };

  const studentId = sp.get('studentId');
  if (studentId) cfg.studentId = studentId;

  const studentName = sp.get('studentName');
  if (studentName) cfg.studentName = studentName;

  const countryId = sp.get('country') ?? sp.get('countryId');
  if (countryId) cfg.countryId = countryId;

  const routeId = sp.get('route') ?? sp.get('routeId');
  if (
    routeId === 'urban_practice' ||
    routeId === 'boulevard_multilane' ||
    routeId === 'highway_multilane' ||
    routeId === 'full_exam' ||
    routeId === 'open_city'
  ) {
    cfg.routeId = routeId;
  }

  const mode = sp.get('mode');
  if (mode === 'exam' || mode === 'guided') cfg.sessionMode = mode;

  const weather = sp.get('weather');
  if (weather === 'clear' || weather === 'rain' || weather === 'storm') cfg.weatherMode = weather;

  const transmission = sp.get('transmission') ?? sp.get('gearbox');
  if (transmission === 'automatic' || transmission === 'manual') {
    cfg.transmissionMode = transmission;
  }

  const timeOfDay = sp.get('time');
  if (timeOfDay === 'morning' || timeOfDay === 'golden' || timeOfDay === 'dusk') {
    cfg.timeOfDay = timeOfDay;
  }

  const steering = sp.get('steering');
  if (steering === 'wheel' || steering === 'buttons') {
    cfg.steeringStyle = steering;
  }

  return cfg;
}

export function isFlutterHostAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.ViaRealFlutter ||
      window.flutter_inappwebview ||
      new URLSearchParams(window.location.search).get('embedded') === 'flutter'
  );
}

/**
 * Emits a structured JSON event to the host Flutter app (supporting both
 * `webview_flutter`, `flutter_inappwebview`, and iframe `window.parent.postMessage`).
 * Safe no-op when running standalone in a normal browser.
 */
export function emitToFlutter(
  type: FlutterOutgoingEventType,
  payload: Record<string, unknown>,
  studentId?: string
): void {
  if (typeof window === 'undefined') return;
  const msg: FlutterOutgoingMessage = {
    source: 'viareal_3d',
    version: 1,
    type,
    timestamp: Date.now(),
    studentId,
    payload,
  };
  const serialized = JSON.stringify(msg);

  try {
    if (window.ViaRealFlutter?.postMessage) {
      window.ViaRealFlutter.postMessage(serialized);
      return;
    }
  } catch {
    // Ignore channel errors
  }

  try {
    if (window.flutter_inappwebview?.callHandler) {
      void window.flutter_inappwebview.callHandler('ViaRealFlutter', msg);
      return;
    }
  } catch {
    // Ignore channel errors
  }

  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

export function serializeExamResultForFlutter(params: {
  hud: HudSnapshot;
  routeId: RouteId;
  routeName: string;
  countryId: string;
  countryName: string;
  sessionMode: DrivingSessionMode;
  studentId?: string;
  studentName?: string;
}): Record<string, unknown> {
  const { hud, routeId, routeName, countryId, countryName, sessionMode, studentId, studentName } =
    params;
  return {
    studentId: studentId ?? null,
    studentName: studentName ?? null,
    countryId,
    countryName,
    routeId,
    routeName,
    sessionMode,
    transmissionMode: hud.transmissionMode,
    weatherMode: hud.weatherMode,
    score: hud.score,
    passed: hud.passed,
    elapsedSec: Math.round(hud.elapsedSec * 10) / 10,
    distanceM: Math.round(hud.distanceM),
    totalLengthM: Math.round(hud.totalLengthM),
    counts: hud.counts,
    events: hud.events.map((ev: RuleEvent) => ({
      id: ev.id,
      ruleCode: ev.ruleCode,
      title: ev.title,
      detail: ev.detail,
      severity: ev.severity,
      pointsDelta: ev.pointsDelta,
      timestampSec: Math.round(ev.timestampSec * 10) / 10,
    })),
  };
}

/** Triggers subtle native haptic feedback on supported mobile devices */
export function triggerHaptic(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported browsers / iOS WebKit
  }
}

/** Detects touch/mobile devices cleanly (including Flutter WebView on Android/iOS) */
export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 540;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|wv/i.test(navigator.userAgent);
  return coarsePointer || mobileUa || smallViewport;
}
