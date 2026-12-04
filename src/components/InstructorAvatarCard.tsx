import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  CheckCircle2,
  EyeOff,
  Navigation,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { InstructorMessage } from '../game/instructor';
import { TrafficSignIcon } from './TrafficSignIcon';

const INSTRUCTOR_AVATAR_URL =
  '/src/assets/images/driving_instructor_avatar_1795772401379.jpg';

export interface InstructorTranscriptEntry extends InstructorMessage {
  spokenAtSec: number;
}

interface InstructorAvatarCardProps {
  message: InstructorMessage | null;
  history: InstructorTranscriptEntry[];
  voiceEnabled: boolean;
  isSpeaking: boolean;
  voiceError?: string | null;
  defensiveRating?: { label: string; normalized: number } | null;
  stopText?: 'STOP' | 'PARE';
  showTether?: boolean;
  dropdownSide?: 'right' | 'left';
  onToggleVoice: () => void;
  onHide: () => void;
}

function formatElapsed(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const InstructorAvatarCard: React.FC<InstructorAvatarCardProps> = ({
  message,
  history,
  voiceEnabled,
  isSpeaking,
  voiceError = null,
  defensiveRating = null,
  stopText = 'STOP',
  showTether = true,
  dropdownSide = 'right',
  onToggleVoice,
  onHide,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [userScrolledUp, setUserScrolledUp] = useState(false);

  const scrollFeedRef = useRef<HTMLDivElement | null>(null);
  const latestItemRef = useRef<HTMLDivElement | null>(null);

  // Chronological order (oldest -> newest at bottom) so each new instruction smoothly rises UP from below!
  const chronologicalEntries: InstructorTranscriptEntry[] = React.useMemo(() => {
    if (history.length > 0) {
      return [...history].reverse();
    }
    if (message) {
      return [{ ...message, spokenAtSec: 0 }];
    }
    return [];
  }, [history, message]);

  const latestId = message?.id ?? (history[0]?.id ?? null);

  // Smoothly scroll upward to reveal every new complete instruction in real time unless user manually scrolled up
  useEffect(() => {
    const feed = scrollFeedRef.current;
    if (!feed || userScrolledUp) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Wait 1 frame so the newly mounted full-height item is measured cleanly before smooth scrolling
    const raf = window.requestAnimationFrame(() => {
      feed.scrollTo({
        top: feed.scrollHeight,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [latestId, chronologicalEntries.length, userScrolledUp]);

  const handleFeedScroll = () => {
    const feed = scrollFeedRef.current;
    if (!feed) return;
    const distanceFromBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    setUserScrolledUp(distanceFromBottom > 28);
  };

  const jumpToLatest = () => {
    setUserScrolledUp(false);
    const feed = scrollFeedRef.current;
    if (!feed) return;
    feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
  };

  const mood = message?.mood ?? 'guide';
  const idleRingClass =
    mood === 'urgent'
      ? 'border-rose-400/80'
      : mood === 'warning'
        ? 'border-amber-400/75'
        : mood === 'praise'
          ? 'border-emerald-400/70'
          : 'border-white/35';

  const topHairlineGradient =
    mood === 'urgent'
      ? 'linear-gradient(90deg, rgba(251,113,133,0.92), rgba(251,113,133,0.22), transparent)'
      : mood === 'warning'
        ? 'linear-gradient(90deg, rgba(251,191,36,0.92), rgba(251,191,36,0.22), transparent)'
        : mood === 'praise'
          ? 'linear-gradient(90deg, rgba(52,211,153,0.92), rgba(52,211,153,0.22), transparent)'
          : 'linear-gradient(90deg, rgba(56,189,248,0.88), rgba(56,189,248,0.2), transparent)';

  const liveHintColor =
    mood === 'urgent'
      ? 'text-rose-200'
      : mood === 'warning'
        ? 'text-amber-200'
        : mood === 'praise'
          ? 'text-emerald-200'
          : 'text-sky-200';

  const sideAnchorClass =
    dropdownSide === 'left'
      ? 'right-[calc(100%+10px)] items-end'
      : 'left-[calc(100%+10px)] items-start';

  const tetherColor = isSpeaking ? 'rgba(52, 211, 153, 0.92)' : 'rgba(226, 232, 240, 0.62)';

  return (
    <aside
      aria-label="Instrutor Carlos"
      className="relative flex flex-col items-center pointer-events-none select-none"
    >
      {/* Centered circular instructor avatar + always-visible scrollable transparent instruction stream */}
      <div className="relative flex items-start justify-center">
        {/* Avatar button (clicking jumps to latest instruction) */}
        <button
          type="button"
          onClick={jumpToLatest}
          title="Instrutor Carlos · Ir para a orientação atual"
          className="pointer-events-auto group relative w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          {/* Expanding green acoustic ripple waves while speaking */}
          {isSpeaking && (
            <>
              <span
                aria-hidden="true"
                className="instructor-speak-ripple absolute -inset-1 rounded-full border-2 border-emerald-400/75 pointer-events-none"
              />
              <span
                aria-hidden="true"
                className="instructor-speak-ripple-delayed absolute -inset-1 rounded-full border-2 border-emerald-300/60 pointer-events-none"
              />
            </>
          )}

          {/* Animated spinning emerald border when speaking */}
          {isSpeaking && (
            <span
              aria-hidden="true"
              className="instructor-speak-spin absolute -inset-[3px] rounded-full pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, #10b981 0deg, #6ee7b7 75deg, rgba(16,185,129,0.18) 150deg, #34d399 240deg, #10b981 360deg)',
                boxShadow: '0 0 16px rgba(16, 185, 129, 0.5)',
              }}
            />
          )}

          {/* Avatar portrait core */}
          <span
            className={`relative z-10 w-12 h-12 sm:w-13 sm:h-13 rounded-full overflow-hidden border-2 bg-[#111827] shadow-xl flex items-center justify-center transition-colors duration-200 ${
              isSpeaking
                ? 'border-emerald-400'
                : `${idleRingClass} group-hover:border-sky-300`
            }`}
          >
            {!imgFailed ? (
              <img
                src={INSTRUCTOR_AVATAR_URL}
                alt="Instrutor Carlos"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="font-display text-xs font-bold text-sky-300">IC</span>
            )}
          </span>

          {/* Compact referenced road sign miniature on bottom-left rim of the avatar */}
          {message?.signType && (
            <span
              aria-hidden="true"
              className="absolute -bottom-1 -left-1 z-20 p-0.5 rounded-full bg-[#0b0f17]/90 border border-white/25 shadow-md"
            >
              <TrafficSignIcon type={message.signType} size={17} stopText={stopText} />
            </span>
          )}
        </button>

        {/* ALWAYS-VISIBLE SCROLLABLE TRANSPARENT INSTRUCTION CARD (Each instruction 100% visible, rises smoothly upward) */}
        <div className={`absolute top-0 flex flex-col ${sideAnchorClass}`}>
          <div
            role="region"
            aria-label="Instruções em tempo real do Instrutor Carlos"
            className="pointer-events-auto relative w-[min(395px,72vw)] sm:w-[430px] rounded-xl border border-white/18 shadow-[0_10px_30px_rgba(0,0,0,0.32)] backdrop-blur-[6px] overflow-hidden transition-colors duration-200"
            style={{
              background:
                'linear-gradient(155deg, rgba(8, 13, 24, 0.46) 0%, rgba(11, 17, 30, 0.34) 100%)',
            }}
          >
            {/* 1.5px semantic mood accent hairline along top edge */}
            <div
              aria-hidden="true"
              className="h-[1.5px] w-full"
              style={{ backgroundImage: topHairlineGradient }}
            />

            {/* Compact single-row header: Instructor name · Live synchronized road status + Voice & Hide controls */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10">
              <div className="flex items-center gap-1.5 min-w-0 text-[11px] leading-none [text-shadow:0_1px_3px_rgba(0,0,0,0.92)]">
                <span className="font-semibold text-white whitespace-nowrap shrink-0">
                  Instrutor Carlos
                </span>
                <span aria-hidden="true" className="text-white/40 shrink-0">
                  ·
                </span>
                <span
                  className={`font-medium tabular-nums truncate ${
                    isSpeaking ? 'text-emerald-300' : liveHintColor
                  }`}
                  title={message?.actionHint ?? 'Acompanhamento em tempo real'}
                >
                  {message?.actionHint ?? 'Acompanhamento em tempo real'}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {defensiveRating && (
                  <span
                    title={`Avaliação defensiva em tempo real: ${defensiveRating.label}`}
                    className={`hidden sm:inline text-[10px] font-semibold whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-950/55 border ${
                      defensiveRating.normalized >= 0.72
                        ? 'text-emerald-300 border-emerald-400/35'
                        : defensiveRating.normalized >= 0.45
                          ? 'text-amber-200 border-amber-400/35'
                          : 'text-rose-200 border-rose-400/40'
                    }`}
                  >
                    {defensiveRating.label}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onToggleVoice}
                  title={voiceEnabled ? 'Silenciar voz' : 'Ativar voz'}
                  aria-label={voiceEnabled ? 'Silenciar voz do instrutor' : 'Ativar voz do instrutor'}
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    voiceEnabled
                      ? 'text-emerald-300 hover:bg-white/12'
                      : 'text-slate-300/75 hover:text-white hover:bg-white/12'
                  }`}
                >
                  {voiceEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onHide}
                  title="Ocultar instrutor"
                  aria-label="Ocultar instrutor"
                  className="p-1 rounded-md text-slate-300/80 hover:text-white hover:bg-white/12 transition-colors cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Subtle voice fallback notice if active */}
            {voiceError && voiceEnabled && (
              <div className="px-3 py-1 bg-amber-500/14 border-b border-amber-400/20 text-[10.5px] text-amber-100 leading-snug [text-shadow:0_1px_2px_rgba(0,0,0,0.85)]">
                {voiceError}
              </div>
            )}

            {/* Scrollable Transparent Rising Instruction Feed (Every instruction 100% fully visible, never clipped) */}
            <div
              ref={scrollFeedRef}
              onScroll={handleFeedScroll}
              aria-live="polite"
              className="relative h-[138px] sm:h-[154px] overflow-y-auto overscroll-contain px-3 py-2 space-y-2.5 select-text scroll-smooth"
            >
              {chronologicalEntries.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed font-medium text-white/95 [text-shadow:0_1px_4px_rgba(0,0,0,0.92)]">
                  Instrutor Carlos pronto. Arranca suavemente pela faixa da direita para receber
                  orientações em tempo real baseadas no Código de Estrada.
                </p>
              ) : (
                chronologicalEntries.map((entry, idx) => {
                  const isLatest = idx === chronologicalEntries.length - 1;
                  const entryActionColor =
                    entry.mood === 'praise'
                      ? 'text-emerald-200'
                      : entry.mood === 'urgent'
                        ? 'text-rose-200'
                        : entry.mood === 'warning'
                          ? 'text-amber-200'
                          : 'text-sky-200';

                  return (
                    <div
                      key={entry.id}
                      ref={isLatest ? latestItemRef : undefined}
                      className={`rounded-lg px-2.5 py-2 transition-opacity duration-300 ${
                        isLatest
                          ? 'instructor-rise-in bg-slate-950/38 border border-white/14 opacity-100'
                          : 'bg-transparent border border-transparent opacity-68 hover:opacity-95'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {entry.signType && (
                          <div className="shrink-0 mt-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">
                            <TrafficSignIcon
                              type={entry.signType}
                              size={24}
                              stopText={stopText}
                            />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[10.5px] mb-1 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                            <span
                              className={
                                isLatest
                                  ? isSpeaking
                                    ? 'font-semibold text-emerald-300'
                                    : 'font-semibold text-sky-200'
                                  : 'text-slate-300/85'
                              }
                            >
                              {isLatest
                                ? isSpeaking
                                  ? 'A falar agora'
                                  : 'Orientação atual'
                                : `Orientação #${idx + 1}`}
                            </span>
                            <span className="font-mono-num text-slate-300/80">
                              {formatElapsed(entry.spokenAtSec)}
                            </span>
                          </div>

                          {/* Complete untruncated instruction explaining WHAT to do and WHY per Traffic Code */}
                          <p
                            className={`text-[12.5px] leading-[1.45] whitespace-normal break-words tracking-[0.008em] [text-shadow:0_1px_4px_rgba(0,0,0,0.95)] ${
                              isLatest ? 'text-white font-medium' : 'text-slate-100/88'
                            }`}
                          >
                            {entry.text}
                          </p>

                          {entry.actionHint && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-snug [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                              {entry.mood === 'praise' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                              ) : entry.mood === 'urgent' || entry.mood === 'warning' ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              ) : (
                                <Navigation className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                              )}
                              <span className={`${entryActionColor} font-semibold tabular-nums`}>
                                {entry.actionHint}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Subtle floating button to snap back to latest live instruction when user scrolled up */}
            {userScrolledUp && chronologicalEntries.length > 1 && (
              <button
                type="button"
                onClick={jumpToLatest}
                className="absolute bottom-2 right-3 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/80 hover:bg-slate-900/95 border border-white/20 text-[10.5px] font-medium text-sky-200 shadow-lg backdrop-blur-sm cursor-pointer transition-colors"
              >
                <ArrowDown className="w-3 h-3" />
                <span>Atual</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Vertical dashed tether connecting the elevated avatar straight down to the car roof */}
      {showTether && (
        <div
          aria-hidden="true"
          className="flex flex-col items-center pointer-events-none"
        >
          <div
            className="w-[2px] transition-colors duration-200"
            style={{
              height: 'var(--tether-h, 165px)',
              backgroundImage: `repeating-linear-gradient(to bottom, ${tetherColor} 0px, ${tetherColor} 6px, transparent 6px, transparent 12px)`,
              WebkitMaskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.38) 50%, rgba(0,0,0,0.9) 100%)',
              maskImage:
                'linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.38) 50%, rgba(0,0,0,0.9) 100%)',
            }}
          />
          {/* Tiny roof anchor ring directly on the car roof */}
          <div
            className={`w-2 h-2 rounded-full border transition-colors duration-200 ${
              isSpeaking
                ? 'bg-emerald-400/90 border-emerald-200 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                : 'bg-slate-200/75 border-white/80'
            }`}
          />
        </div>
      )}
    </aside>
  );
};
