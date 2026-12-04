import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  Film,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { InstructorMood } from '../game/instructor';
import { buildReplayVoiceScript, getReplayErrorCoaching } from '../game/replayCoach';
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
        colorClass: 'text-red-300 border-red-500/45 bg-red-500/15',
        pinColor: 'bg-red-500',
      };
    case 'grave':
      return {
        label: 'Contraordenação Grave',
        colorClass: 'text-rose-300 border-rose-500/45 bg-rose-500/15',
        pinColor: 'bg-rose-500',
      };
    case 'medium':
      return {
        label: 'Falta Média',
        colorClass: 'text-orange-300 border-orange-400/45 bg-orange-500/15',
        pinColor: 'bg-orange-400',
      };
    case 'minor':
      return {
        label: 'Falta Leve',
        colorClass: 'text-amber-200 border-amber-400/45 bg-amber-500/15',
        pinColor: 'bg-amber-400',
      };
    default:
      return {
        label: 'Cumprimento',
        colorClass: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/12',
        pinColor: 'bg-emerald-400',
      };
  }
}

const CAMERA_OPTIONS: Array<{ id: ReplayCameraPreset; label: string }> = [
  { id: 'chase', label: 'Atrás' },
  { id: 'aerial', label: 'Aérea' },
  { id: 'orbit', label: '360°' },
  { id: 'cockpit', label: 'Interior' },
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
  onExit,
}) => {
  const [coachCollapsed, setCoachCollapsed] = useState(false);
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

  // Determine active error: prefer engine's focusedErrorId, or nearest error within ±2.5s of playhead, or first error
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

  // Automatically narrate error explanation and correction advice when replay reaches a marked event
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

    setCoachCollapsed(false);
    speakRef.current(script, mood);
  }, [replay.reachedEventSeq, replay.reachedEventId, autoVoiceOver, errorEvents, country]);

  const handleToggleSpeech = () => {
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
    const nextIdx = activeErrorIdx >= 0 && activeErrorIdx < errorEvents.length - 1 ? activeErrorIdx + 1 : 0;
    handleSelectError(errorEvents[nextIdx]);
  };

  const duration = Math.max(0.01, replay.durationSec);
  const progressPct = Math.min(100, Math.max(0, (replay.currentTimeSec / duration) * 100));
  const isSpeedingNow = replay.speedKmh > replay.activeSpeedLimit + 5;

  return (
    <div className="fixed inset-0 z-30 pointer-events-none">
      {/* TOP-LEFT COMPACT REPLAY TELEMETRY BAR */}
      <div className="absolute top-4 left-4 right-4 sm:right-auto flex flex-wrap items-center gap-2.5 pointer-events-none">
        <div
          className="pointer-events-auto flex items-center gap-3 px-3.5 py-2 rounded-xl border border-white/12 shadow-xl"
          style={{ backgroundColor: 'rgba(11, 16, 26, 0.92)' }}
        >
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            {returnLabel}
          </button>

          <div className="h-5 w-px bg-white/12" />

          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wide text-white uppercase whitespace-nowrap">
                Replay 3D · {errorEvents.length}{' '}
                {errorEvents.length === 1 ? 'erro' : 'erros'}
              </div>
              <div className="text-[11px] text-slate-400 truncate max-w-[180px] sm:max-w-[240px]">
                {replay.zoneName || routeName}
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-5 w-px bg-white/12" />

          {/* Live Replayed Vehicle Telemetry */}
          <div className="hidden sm:flex items-center gap-2.5 text-xs font-mono-num">
            <span className={isSpeedingNow ? 'text-rose-400 font-bold' : 'text-slate-100 font-semibold'}>
              {replay.speedKmh} <span className="text-[10px] text-slate-400">/ {replay.activeSpeedLimit} km/h</span>
            </span>

            <div className="flex items-center gap-1">
              <ArrowLeft
                className={`w-3.5 h-3.5 ${
                  replay.blinkerLeft || replay.hazardLights ? 'text-amber-400' : 'text-slate-600'
                }`}
              />
              <ArrowRight
                className={`w-3.5 h-3.5 ${
                  replay.blinkerRight || replay.hazardLights ? 'text-amber-400' : 'text-slate-600'
                }`}
              />
              <Lightbulb
                className={`w-3.5 h-3.5 ml-0.5 ${
                  replay.headlightMode === 'high'
                    ? 'text-sky-400'
                    : replay.headlightMode === 'dipped'
                      ? 'text-emerald-400'
                      : 'text-slate-600'
                }`}
              />
            </div>

            {replay.braking && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-300 bg-rose-500/20 border border-rose-500/35 px-1.5 py-0.5 rounded">
                Travão
              </span>
            )}
          </div>
        </div>
      </div>

      {/* TOP-RIGHT ERROR EXPLANATION & CORRECTION GUIDE CARD */}
      <div className="absolute top-20 sm:top-4 right-4 w-[calc(100vw-2rem)] sm:w-[370px] max-h-[calc(100vh-14.5rem)] flex flex-col pointer-events-none">
        {activeError && coaching ? (
          <div
            className="pointer-events-auto rounded-xl border border-white/14 shadow-2xl overflow-hidden flex flex-col"
            style={{ backgroundColor: 'rgba(11, 16, 26, 0.94)' }}
          >
            {/* Card Header + Collapse Toggle */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0e1524]">
              <div className="flex items-center gap-2 min-w-0">
                {activeError.severity === 'grave' || activeError.severity === 'very_grave' ? (
                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="text-xs font-bold text-white truncate">
                  Erro {activeErrorIdx + 1} de {errorEvents.length} · {coaching.category}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  title={isSpeaking ? 'Parar explicação por voz' : 'Ouvir explicação e correção'}
                  aria-label={isSpeaking ? 'Parar explicação por voz' : 'Ouvir explicação e correção'}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isSpeaking
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                      : 'bg-white/6 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCoachCollapsed((c) => !c)}
                  aria-label={coachCollapsed ? 'Expandir explicação' : 'Minimizar explicação'}
                  className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  {coachCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {isSpeaking && (
              <div className="px-4 py-1.5 bg-sky-500/12 border-b border-sky-400/25 flex items-center justify-between gap-2 text-[11px] text-sky-200">
                <div className="flex items-center gap-2 min-w-0">
                  <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate font-medium">
                    Instrutor Carlos a explicar o erro e a correção
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onStopCoaching}
                  className="text-[11px] font-semibold text-sky-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Parar
                </button>
              </div>
            )}

            {!coachCollapsed && (
              <div className="p-4 space-y-3.5 overflow-y-auto">
                {/* Title + Sign Icon + Severity */}
                <div className="flex items-start gap-3">
                  {activeError.signType && (
                    <div className="shrink-0 mt-0.5">
                      <TrafficSignIcon
                        type={activeError.signType}
                        size={38}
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

                {/* O que aconteceu */}
                <div className="rounded-lg bg-rose-500/[0.08] border border-rose-500/25 p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                    O que aconteceu
                  </div>
                  <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                    {coaching.whatHappened}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                    {coaching.whyItMatters}
                  </p>
                </div>

                {/* Como corrigir passo a passo */}
                <div className="rounded-lg bg-emerald-500/[0.08] border border-emerald-400/25 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Como corrigir
                  </div>
                  <ol className="mt-2 space-y-1.5">
                    {coaching.howToFixSteps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-100 leading-relaxed">
                        <span className="w-4 h-4 rounded bg-emerald-500/20 text-emerald-300 font-mono-num text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Regra de Ouro */}
                <div className="rounded-lg bg-sky-500/[0.09] border border-sky-400/25 px-3 py-2 text-xs text-sky-100">
                  <span className="font-bold text-sky-300">Regra de Ouro: </span>
                  {coaching.keyRuleSummary}
                </div>

                {/* Quick Replay & Next/Prev Error Buttons */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSetSpeed(0.5);
                      handleSelectError(activeError, false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Rever em câmara lenta
                  </button>

                  {errorEvents.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handlePrevError}
                        title="Erro anterior"
                        aria-label="Erro anterior"
                        className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextError}
                        title="Próximo erro"
                        aria-label="Próximo erro"
                        className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-200 transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            className="pointer-events-auto rounded-xl border border-emerald-400/30 p-4 shadow-xl"
            style={{ backgroundColor: 'rgba(11, 16, 26, 0.92)' }}
          >
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Condução sem infrações registadas
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Pode rever toda a sua trajetória em 3D e alternar entre as câmaras Atrás, Aérea, 360° e Interior.
            </p>
          </div>
        )}
      </div>

      {/* UNIFIED BOTTOM REPLAY TIMELINE & CAMERA DOCK */}
      <div className="absolute bottom-4 inset-x-4 flex justify-center pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-4xl rounded-2xl border border-white/14 shadow-2xl px-4 py-3 space-y-2.5"
          style={{ backgroundColor: 'rgba(11, 16, 26, 0.94)' }}
        >
          {/* Timeline Scrubber with Clickable Error Pins */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
              <span className="text-slate-200 font-semibold">{formatTime(replay.currentTimeSec)}</span>
              <span className="hidden sm:inline text-slate-400 font-sans">
                {errorEvents.length > 0
                  ? 'Clique nos marcadores vermelhos/âmbar na barra para saltar diretamente para cada erro'
                  : 'Arraste a linha do tempo para inspecionar qualquer ponto do percurso'}
              </span>
              <span>{formatTime(replay.durationSec)}</span>
            </div>

            <div className="relative h-6 flex items-center">
              {/* Background Track */}
              <div className="w-full h-2 rounded-full bg-white/12 overflow-hidden">
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Error Marker Pins along the Timeline */}
              {errorEvents.map((evt) => {
                const leftPct = Math.min(99, Math.max(1, (evt.timestampSec / duration) * 100));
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
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 rounded-full border-2 border-[#0b101a] transition-transform cursor-pointer ${badge.pinColor} ${
                      isSelected ? 'w-4 h-4 scale-125 ring-2 ring-white/80' : 'w-3 h-3 hover:scale-125'
                    }`}
                  />
                );
              })}

              {/* Native Accessible Range Input overlaid for smooth dragging */}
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
          </div>

          {/* Playback Controls + Speed + Auto-Pause + Auto-Voice + Camera Angle Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
            {/* Left: Transport Buttons */}
            <div className="flex items-center gap-1.5">
              {errorEvents.length > 0 && (
                <button
                  type="button"
                  onClick={handlePrevError}
                  title="Erro anterior"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/7 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Erro Ant.</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSeekWithStop(replay.currentTimeSec - 3)}
                title="Recuar 3 segundos (←)"
                className="px-2 py-1.5 rounded-lg bg-white/7 hover:bg-white/14 border border-white/10 text-xs font-mono-num text-slate-200 transition-colors cursor-pointer"
              >
                -3s
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                title={replay.playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)'}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                {replay.playing ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Reproduzir
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSeekWithStop(replay.currentTimeSec + 3)}
                title="Avançar 3 segundos (→)"
                className="px-2 py-1.5 rounded-lg bg-white/7 hover:bg-white/14 border border-white/10 text-xs font-mono-num text-slate-200 transition-colors cursor-pointer"
              >
                +3s
              </button>

              {errorEvents.length > 0 && (
                <button
                  type="button"
                  onClick={handleNextError}
                  title="Próximo erro"
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/7 hover:bg-white/14 border border-white/10 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="hidden md:inline">Próx. Erro</span>
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Center: Playback Speed, Auto-pause & Auto-voice on errors */}
            <div className="flex items-center gap-2">
              <div className="flex items-center p-0.5 rounded-lg bg-[#080c14] border border-white/10">
                {SPEED_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onSetSpeed(rate)}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono-num font-semibold transition-colors cursor-pointer ${
                      replay.playbackRate === rate
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              {errorEvents.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleAutoPause(!replay.autoPauseOnErrors)}
                    title="Pausar automaticamente ao atingir cada erro"
                    aria-pressed={replay.autoPauseOnErrors}
                    className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      replay.autoPauseOnErrors
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Auto-pausa erros
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAutoVoice}
                    title={
                      autoVoiceOver
                        ? 'Desativar narração automática ao atingir cada erro'
                        : 'Ativar narração automática do instrutor ao atingir cada erro'
                    }
                    aria-pressed={autoVoiceOver}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      autoVoiceOver
                        ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {autoVoiceOver ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    Voz automática
                  </button>
                </>
              )}
            </div>

            {/* Right: 3D Camera Angles */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#080c14] border border-white/10">
              <Camera className="w-3.5 h-3.5 text-sky-400 mx-1.5 shrink-0" />
              {CAMERA_OPTIONS.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSetCamera(cam.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    replay.cameraPreset === cam.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
