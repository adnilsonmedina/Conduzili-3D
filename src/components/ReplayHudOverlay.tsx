import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  Lightbulb,
  Move,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { InstructorMood } from '../game/instructor';
import { buildReplayVoiceScript, getReplayErrorCoaching } from '../game/replayCoach';
import { triggerHaptic } from '../game/flutterBridge';
import type {
  CountryCodeConfig,
  EventSeverity,
  ReplayCameraPreset,
  ReplaySnapshot,
  RuleEvent,
} from '../game/types';
import { TrafficSignIcon } from './TrafficSignIcon';

interface ReplayHudOverlayProps {
  replay: ReplaySnapshot;
  events: RuleEvent[];
  country: CountryCodeConfig;
  routeName: string;
  returnLabel: string;
  isSpeaking: boolean;
  defaultAutoVoice?: boolean;
  onSpeakCoaching: (text: string, mood: InstructorMood) => void;
  onStopCoaching: () => void;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onJumpToError: (eventId: string, leadInSec?: number, camera?: ReplayCameraPreset) => void;
  onSetSpeed: (rate: 0.25 | 0.5 | 1 | 2) => void;
  onSetCamera: (preset: ReplayCameraPreset) => void;
  onToggleAutoPause: (enabled: boolean) => void;
  freeCamMode: 'rotate' | 'pan';
  onToggleFreeCamMode: () => void;
  onZoomFreeCam: (factor: number) => void;
  onRecenterFreeCam: () => void;
  onExit: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function severityBadge(sev: EventSeverity): { label: string; colorClass: string; pinColor: string } {
  switch (sev) {
    case 'very_grave':
      return {
        label: 'Contraordenação Muito Grave',
        colorClass: 'text-red-200 border-red-400/55 bg-red-600/30',
        pinColor: 'bg-red-500',
      };
    case 'grave':
      return {
        label: 'Contraordenação Grave',
        colorClass: 'text-rose-200 border-rose-400/55 bg-rose-600/30',
        pinColor: 'bg-rose-500',
      };
    case 'medium':
      return {
        label: 'Falta Média',
        colorClass: 'text-orange-200 border-orange-400/55 bg-orange-500/30',
        pinColor: 'bg-orange-400',
      };
    case 'minor':
      return {
        label: 'Falta Leve',
        colorClass: 'text-amber-100 border-amber-400/55 bg-amber-500/30',
        pinColor: 'bg-amber-400',
      };
    default:
      return {
        label: 'Cumprimento',
        colorClass: 'text-emerald-200 border-emerald-400/45 bg-emerald-600/25',
        pinColor: 'bg-emerald-400',
      };
  }
}

const CAMERA_OPTIONS: Array<{ id: ReplayCameraPreset; label: string; shortLabel: string }> = [
  { id: 'chase', label: 'Atrás', shortLabel: 'Atrás' },
  { id: 'aerial', label: 'Aérea', shortLabel: 'Aérea' },
  { id: 'orbit', label: '360°', shortLabel: '360°' },
  { id: 'cockpit', label: 'Interior', shortLabel: 'Int.' },
];

const SPEED_OPTIONS: Array<0.25 | 0.5 | 1 | 2> = [0.25, 0.5, 1, 2];

export const ReplayHudOverlay: React.FC<ReplayHudOverlayProps> = ({
  replay,
  events,
  country,
  routeName,
  returnLabel,
  isSpeaking,
  defaultAutoVoice = true,
  onSpeakCoaching,
  onStopCoaching,
  onTogglePlay,
  onSeek,
  onJumpToError,
  onSetSpeed,
  onSetCamera,
  onToggleAutoPause,
  freeCamMode,
  onToggleFreeCamMode,
  onZoomFreeCam,
  onRecenterFreeCam,
  onExit,
}) => {
  // Keep coaching drawer closed by default so the 3D road and car are 100% unobstructed
  const [coachOpen, setCoachOpen] = useState(false);
  const [autoVoiceOver, setAutoVoiceOver] = useState<boolean>(defaultAutoVoice);
  const lastSpokenSeqRef = useRef<number>(0);
  const speakRef = useRef(onSpeakCoaching);
  const stopRef = useRef(onStopCoaching);
  speakRef.current = onSpeakCoaching;
  stopRef.current = onStopCoaching;

  // Chronological list of infraction errors (earliest -> latest)
  const errorEvents = useMemo(
    () =>
      [...events]
        .filter((e) => e.severity !== 'compliant')
        .sort((a, b) => a.timestampSec - b.timestampSec),
    [events],
  );

  // Determine active error: prefer engine's focusedErrorId, or nearest error to playhead
  const activeError = useMemo<RuleEvent | null>(() => {
    if (errorEvents.length === 0) return null;
    if (replay.focusedErrorId) {
      const found = errorEvents.find((e) => e.id === replay.focusedErrorId);
      if (found) return found;
    }
    let closest: RuleEvent | null = null;
    let bestDist = Infinity;
    for (const evt of errorEvents) {
      const d = Math.abs(evt.timestampSec - replay.currentTimeSec);
      if (d < bestDist) {
        bestDist = d;
        closest = evt;
      }
    }
    return closest ?? errorEvents[0];
  }, [errorEvents, replay.focusedErrorId, replay.currentTimeSec]);

  const activeErrorIdx = activeError ? errorEvents.findIndex((e) => e.id === activeError.id) : -1;

  const coaching = useMemo(
    () => (activeError ? getReplayErrorCoaching(activeError, country) : null),
    [activeError, country],
  );

  // Stop speech cleanly when unmounting replay HUD
  useEffect(() => {
    return () => {
      stopRef.current();
    };
  }, []);

  // Automatically narrate error explanation when replay reaches a marked event (without blocking the screen)
  useEffect(() => {
    if (replay.reachedEventSeq <= 0 || replay.reachedEventSeq === lastSpokenSeqRef.current) {
      return;
    }
    lastSpokenSeqRef.current = replay.reachedEventSeq;
    if (!autoVoiceOver || !replay.reachedEventId) return;

    const evt = errorEvents.find((e) => e.id === replay.reachedEventId);
    if (!evt) return;

    const guide = getReplayErrorCoaching(evt, country);
    const script = buildReplayVoiceScript(evt, guide);
    const mood: InstructorMood =
      evt.severity === 'grave' || evt.severity === 'very_grave' ? 'urgent' : 'warning';

    speakRef.current(script, mood);
  }, [replay.reachedEventSeq, replay.reachedEventId, autoVoiceOver, errorEvents, country]);

  const handleToggleSpeech = () => {
    triggerHaptic(10);
    if (!activeError || !coaching) return;
    if (isSpeaking) {
      onStopCoaching();
      return;
    }
    const script = buildReplayVoiceScript(activeError, coaching);
    const mood: InstructorMood =
      activeError.severity === 'grave' || activeError.severity === 'very_grave'
        ? 'urgent'
        : 'warning';
    onSpeakCoaching(script, mood);
  };

  const handleToggleAutoVoice = () => {
    triggerHaptic(10);
    setAutoVoiceOver((prev) => {
      const next = !prev;
      if (!next) onStopCoaching();
      return next;
    });
  };

  const handleSeekWithStop = (timeSec: number) => {
    onStopCoaching();
    onSeek(timeSec);
  };

  const handleSelectError = (evt: RuleEvent, useRecommendedCam = true) => {
    triggerHaptic(16);
    onStopCoaching();
    const guide = getReplayErrorCoaching(evt, country);
    onJumpToError(evt.id, 2.6, useRecommendedCam ? guide.recommendedCamera : undefined);
  };

  const handlePrevError = () => {
    if (errorEvents.length === 0) return;
    const prevIdx = activeErrorIdx > 0 ? activeErrorIdx - 1 : errorEvents.length - 1;
    handleSelectError(errorEvents[prevIdx]);
  };

  const handleNextError = () => {
    if (errorEvents.length === 0) return;
    const nextIdx =
      activeErrorIdx >= 0 && activeErrorIdx < errorEvents.length - 1 ? activeErrorIdx + 1 : 0;
    handleSelectError(errorEvents[nextIdx]);
  };

  const handleCycleSpeed = () => {
    triggerHaptic(10);
    const idx = SPEED_OPTIONS.indexOf(replay.playbackRate);
    const nextRate = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    onSetSpeed(nextRate);
  };

  const handleCycleCamera = () => {
    triggerHaptic(10);
    const idx = CAMERA_OPTIONS.findIndex((c) => c.id === replay.cameraPreset);
    const nextCam = CAMERA_OPTIONS[(idx + 1) % CAMERA_OPTIONS.length];
    onSetCamera(nextCam.id);
  };

  const currentCam =
    CAMERA_OPTIONS.find((c) => c.id === replay.cameraPreset) ?? CAMERA_OPTIONS[0];
  const duration = Math.max(0.01, replay.durationSec);
  const progressPct = Math.min(100, Math.max(0, (replay.currentTimeSec / duration) * 100));
  const isSpeedingNow = replay.speedKmh > replay.activeSpeedLimit + 5;
  const isSlowOrFast = replay.playbackRate !== 1;
  const isCustomCam = replay.cameraPreset !== 'chase';

  const floatingCircleBase =
    'flex items-center justify-center rounded-full border-2 transition-all duration-150 active:scale-95 cursor-pointer select-none touch-manipulation drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)]';

  return (
    <div className="fixed inset-0 z-30 pointer-events-none">
      {/* Subtle top & bottom readability fades — zero opaque cards blocking road or car */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent pointer-events-none"
      />

      {/* TOP FLOATING BAR — Compact Back Icon + Unboxed Telemetry + Floating Error/Voice Icons */}
      <div className="absolute top-[max(0.65rem,env(safe-area-inset-top))] inset-x-3 sm:inset-x-5 flex items-start justify-between gap-2 pointer-events-none">
        {/* Top-Left: Floating Back Icon + Minimal Unboxed Info */}
        <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(16);
              onExit();
            }}
            title={returnLabel}
            aria-label={returnLabel}
            className={`pointer-events-auto h-11 w-11 sm:w-auto sm:px-3.5 sm:gap-1.5 bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0 ${floatingCircleBase}`}
          >
            <ChevronLeft className="w-5 h-5 shrink-0" />
            <span className="hidden sm:inline">{returnLabel}</span>
          </button>

          {/* Clean unboxed shadowed replay metadata (no card box blocking road) */}
          <div className="min-w-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            <div className="flex items-center gap-2 text-xs font-bold text-white whitespace-nowrap">
              <span className="tracking-wide">Replay 3D</span>
              <span aria-hidden="true" className="text-white/45">
                ·
              </span>
              <span className={`font-mono-num ${isSpeedingNow ? 'text-rose-400' : 'text-white'}`}>
                {replay.speedKmh}
                <span className="text-[10px] font-medium text-slate-300">
                  /{replay.activeSpeedLimit} km/h
                </span>
              </span>
              {replay.braking && (
                <span className="text-[10px] font-extrabold text-rose-400">TRAVÃO</span>
              )}
              {(replay.blinkerLeft || replay.hazardLights) && (
                <ArrowLeft className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
              {(replay.blinkerRight || replay.hazardLights) && (
                <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              )}
              {replay.headlightMode !== 'off' && (
                <Lightbulb
                  className={`w-3.5 h-3.5 shrink-0 ${
                    replay.headlightMode === 'high' ? 'text-sky-400' : 'text-emerald-400'
                  }`}
                />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200/90 truncate max-w-[200px] sm:max-w-[300px]">
              <span className="truncate">{replay.zoneName || routeName}</span>
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span
                className={`shrink-0 font-semibold ${
                  errorEvents.length > 0 ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {errorEvents.length === 0
                  ? '0 erros'
                  : `${errorEvents.length} ${errorEvents.length === 1 ? 'erro' : 'erros'}`}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right: Floating Action Icons (only shown when errors exist so 0-error replay is 100% open) */}
        {errorEvents.length > 0 && (
          <div className="flex items-center gap-2 shrink-0 pointer-events-none">
            <button
              type="button"
              onClick={handleToggleSpeech}
              title={isSpeaking ? 'Parar narração do erro' : 'Ouvir explicação do erro'}
              aria-label={isSpeaking ? 'Parar narração do erro' : 'Ouvir explicação do erro'}
              className={`pointer-events-auto w-11 h-11 ${floatingCircleBase} ${
                isSpeaking
                  ? 'bg-sky-500 border-sky-200 text-slate-950 shadow-[0_0_16px_rgba(14,165,233,0.65)]'
                  : 'bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white'
              }`}
            >
              {isSpeaking ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setCoachOpen((v) => !v);
              }}
              title={coachOpen ? 'Fechar detalhes dos erros' : 'Ver detalhes e correção dos erros'}
              aria-label={
                coachOpen ? 'Fechar detalhes dos erros' : 'Ver detalhes e correção dos erros'
              }
              aria-expanded={coachOpen}
              className={`pointer-events-auto relative w-11 h-11 ${floatingCircleBase} ${
                coachOpen
                  ? 'bg-amber-400 border-amber-100 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                  : 'bg-rose-600 border-rose-200 text-white shadow-[0_0_14px_rgba(225,29,72,0.55)]'
              }`}
            >
              {coachOpen ? <X className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
              {!coachOpen && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-slate-950 border border-white/40 text-[10px] font-mono-num font-extrabold text-amber-300 flex items-center justify-center">
                  {errorEvents.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* ON-DEMAND DISMISSIBLE ERROR EXPLANATION SHEET (only opens when user taps floating error icon) */}
      {coachOpen && activeError && coaching && (
        <div className="absolute top-[calc(max(0.65rem,env(safe-area-inset-top))+3.4rem)] right-3 left-3 sm:left-auto sm:right-5 sm:w-[360px] max-h-[54vh] flex flex-col pointer-events-none">
          <div className="pointer-events-auto rounded-2xl border border-white/18 bg-slate-950/94 shadow-2xl overflow-hidden flex flex-col">
            {/* Sheet Header */}
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 bg-slate-900/90">
              <div className="flex items-center gap-2 min-w-0">
                {activeError.severity === 'grave' || activeError.severity === 'very_grave' ? (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="text-xs font-bold text-white truncate">
                  Erro {activeErrorIdx + 1}/{errorEvents.length} · {coaching.category}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleAutoPause(!replay.autoPauseOnErrors)}
                  title="Pausar automaticamente ao atingir cada erro"
                  aria-pressed={replay.autoPauseOnErrors}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    replay.autoPauseOnErrors
                      ? 'bg-amber-400 border-amber-200 text-slate-950'
                      : 'bg-white/8 border-white/15 text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleAutoVoice}
                  title={
                    autoVoiceOver
                      ? 'Desativar narração automática'
                      : 'Ativar narração automática'
                  }
                  aria-pressed={autoVoiceOver}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    autoVoiceOver
                      ? 'bg-sky-500 border-sky-200 text-slate-950'
                      : 'bg-white/8 border-white/15 text-slate-300 hover:text-white'
                  }`}
                >
                  {autoVoiceOver ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setCoachOpen(false)}
                  aria-label="Fechar painel de erro"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Sheet Body */}
            <div className="p-3.5 space-y-3 overflow-y-auto">
              <div className="flex items-start gap-2.5">
                {activeError.signType && (
                  <div className="shrink-0 mt-0.5">
                    <TrafficSignIcon
                      type={activeError.signType}
                      size={34}
                      stopText={country.stopText}
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`px-1.5 py-0.5 rounded border font-semibold ${severityBadge(activeError.severity).colorClass}`}
                    >
                      {severityBadge(activeError.severity).label}
                    </span>
                    <span className="font-mono-num text-slate-400">
                      {formatTime(activeError.timestampSec)} · {activeError.distanceM} m
                    </span>
                    <span className="font-mono-num font-bold text-rose-400">
                      {activeError.pointsDelta} pts
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white mt-1 leading-snug">
                    {activeError.title}
                  </h3>
                </div>
              </div>

              <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5">
                <div className="text-[11px] font-bold text-rose-300">O que aconteceu</div>
                <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                  {coaching.whatHappened}
                </p>
              </div>

              <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/25 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Como corrigir
                </div>
                <ol className="mt-1.5 space-y-1">
                  {coaching.howToFixSteps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-100 leading-relaxed"
                    >
                      <span className="w-4 h-4 rounded bg-emerald-500/25 text-emerald-200 font-mono-num text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onSetSpeed(0.5);
                    handleSelectError(activeError, false);
                    setCoachOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rever em 0.5x
                </button>

                {errorEvents.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevError}
                      aria-label="Erro anterior"
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextError}
                      aria-label="Próximo erro"
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM CARDLESS FLOATING CONTROLS — Optional 360° Free-Explore Controls + Slim Scrubber + Floating Circular Icons */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-6 flex flex-col items-center gap-2 pointer-events-none">
        {replay.cameraPreset === 'orbit' && (
          <div className="pointer-events-none flex flex-col items-center gap-1.5">
            <span className="text-[10px] sm:text-[11px] font-semibold text-white/95 drop-shadow-[0_1px_5px_rgba(0,0,0,0.95)] text-center px-2">
              {freeCamMode === 'pan'
                ? 'Arraste para percorrer toda a estrada · 2 dedos/scroll para ampliar'
                : 'Arraste para rodar 360° · 2 dedos ou botão direito para percorrer a estrada'}
            </span>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onToggleFreeCamMode();
                }}
                title={
                  freeCamMode === 'pan'
                    ? 'Modo atual: Percorrer Estrada (toque para Rodar 360°)'
                    : 'Modo atual: Rodar 360° (toque para Percorrer Estrada)'
                }
                aria-label="Alternar entre rodar 360° e percorrer a estrada"
                className={`h-9 px-3 gap-1.5 text-[11px] font-bold ${floatingCircleBase} ${
                  freeCamMode === 'pan'
                    ? 'bg-sky-500 border-sky-200 text-slate-950 shadow-[0_0_14px_rgba(14,165,233,0.65)]'
                    : 'bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white'
                }`}
              >
                {freeCamMode === 'pan' ? (
                  <>
                    <Move className="w-3.5 h-3.5 shrink-0" />
                    <span>Mover</span>
                  </>
                ) : (
                  <>
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span>Rodar</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onZoomFreeCam(1.32);
                }}
                title="Afastar vista (ver mais estrada)"
                aria-label="Afastar vista"
                className={`w-9 h-9 bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white ${floatingCircleBase}`}
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onRecenterFreeCam();
                }}
                title="Centrar no carro"
                aria-label="Centrar no carro"
                className={`w-9 h-9 bg-slate-950/88 hover:bg-slate-900 border-white/25 text-amber-300 ${floatingCircleBase}`}
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onZoomFreeCam(0.76);
                }}
                title="Aproximar vista"
                aria-label="Aproximar vista"
                className={`w-9 h-9 bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white ${floatingCircleBase}`}
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Slim Cardless Timeline Scrubber */}
        <div className="pointer-events-auto w-full max-w-lg flex items-center gap-2.5 px-1">
          <span className="text-[11px] font-mono-num font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] shrink-0">
            {formatTime(replay.currentTimeSec)}
          </span>

          <div className="relative flex-1 h-6 flex items-center">
            {/* Sleek translucent track */}
            <div className="w-full h-1.5 rounded-full bg-slate-950/75 border border-white/25 overflow-hidden shadow-md">
              <div
                className="h-full bg-sky-400 rounded-full"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Tactile white scrubber thumb */}
            <div
              aria-hidden="true"
              style={{ left: `${progressPct}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-sky-500 shadow-[0_1px_6px_rgba(0,0,0,0.85)] pointer-events-none"
            />

            {/* Clickable Error Marker Pins */}
            {errorEvents.map((evt) => {
              const leftPct = Math.min(98, Math.max(2, (evt.timestampSec / duration) * 100));
              const isSelected = activeError?.id === evt.id;
              const badge = severityBadge(evt.severity);
              return (
                <button
                  key={evt.id}
                  type="button"
                  title={`${formatTime(evt.timestampSec)} — ${evt.title}`}
                  aria-label={`Saltar para erro: ${evt.title}`}
                  onClick={() => handleSelectError(evt)}
                  style={{ left: `${leftPct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 rounded-full border-2 border-slate-950 transition-transform cursor-pointer ${badge.pinColor} ${
                    isSelected ? 'w-4 h-4 scale-115 ring-2 ring-white' : 'w-3 h-3 hover:scale-125'
                  }`}
                />
              );
            })}

            {/* Native Range Input for smooth touch & mouse scrubbing */}
            <input
              type="range"
              min={0}
              max={duration}
              step={0.05}
              value={replay.currentTimeSec}
              onChange={(e) => handleSeekWithStop(Number(e.target.value))}
              aria-label="Linha do tempo do replay"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
            />
          </div>

          <span className="text-[11px] font-mono-num font-semibold text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] shrink-0">
            {formatTime(replay.durationSec)}
          </span>
        </div>

        {/* Single Row of Floating Circular Icon Buttons — Simple, Fast & Unobtrusive */}
        <div className="pointer-events-auto flex items-center justify-center gap-2 sm:gap-3">
          {/* Previous Error (only when errors exist) */}
          {errorEvents.length > 0 && (
            <button
              type="button"
              onClick={handlePrevError}
              title="Erro anterior"
              aria-label="Erro anterior"
              className={`w-10 h-10 bg-slate-950/88 hover:bg-slate-900 border-rose-400/55 text-rose-300 ${floatingCircleBase}`}
            >
              <SkipBack className="w-4 h-4" />
            </button>
          )}

          {/* Primary Play / Pause Floating Circle */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(16);
              onTogglePlay();
            }}
            title={replay.playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
            aria-label={replay.playing ? 'Pausar' : 'Reproduzir'}
            className={`w-12 h-12 bg-sky-500 hover:bg-sky-400 border-sky-200 text-slate-950 shadow-[0_0_20px_rgba(14,165,233,0.6)] ${floatingCircleBase}`}
          >
            {replay.playing ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          {/* Next Error (only when errors exist) */}
          {errorEvents.length > 0 && (
            <button
              type="button"
              onClick={handleNextError}
              title="Próximo erro"
              aria-label="Próximo erro"
              className={`w-10 h-10 bg-slate-950/88 hover:bg-slate-900 border-rose-400/55 text-rose-300 ${floatingCircleBase}`}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          )}

          {/* Speed Cycle Floating Circle (0.25x -> 0.5x -> 1x -> 2x) */}
          <button
            type="button"
            onClick={handleCycleSpeed}
            title={`Velocidade: ${replay.playbackRate}x (toque para alterar)`}
            aria-label={`Velocidade de reprodução: ${replay.playbackRate}x`}
            className={`w-11 h-11 font-mono-num text-[11px] font-extrabold ${floatingCircleBase} ${
              isSlowOrFast
                ? 'bg-amber-400 border-amber-100 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                : 'bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white'
            }`}
          >
            {replay.playbackRate}x
          </button>

          {/* Camera Angle Cycle Floating Circle (Atrás -> Aérea -> 360° -> Interior) */}
          <button
            type="button"
            onClick={handleCycleCamera}
            title={`Câmara: ${currentCam.label} (toque para alternar)`}
            aria-label={`Alternar câmara (atual: ${currentCam.label})`}
            className={`w-11 h-11 flex-col gap-0.5 ${floatingCircleBase} ${
              isCustomCam
                ? 'bg-emerald-500 border-emerald-200 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.65)]'
                : 'bg-slate-950/88 hover:bg-slate-900 border-white/25 text-white'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span className="text-[8px] font-extrabold leading-none tracking-tight">
              {currentCam.shortLabel}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
