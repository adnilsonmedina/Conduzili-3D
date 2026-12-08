import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  History,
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
  mobileCompact?: boolean;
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
  mobileCompact = false,
  onToggleVoice,
  onHide,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Newest-first entries for clean on-demand history drawer, plus active entry for main Co-Pilot view
  const chronologicalEntries: InstructorTranscriptEntry[] = useMemo(() => {
    if (history.length > 0) {
      return [...history].reverse();
    }
    if (message) {
      return [{ ...message, spokenAtSec: 0 }];
    }
    return [];
  }, [history, message]);

  const activeEntry: InstructorTranscriptEntry | null = useMemo(() => {
    if (chronologicalEntries.length > 0) {
      return chronologicalEntries[chronologicalEntries.length - 1];
    }
    return null;
  }, [chronologicalEntries]);

  const previousEntries = useMemo(() => {
    if (chronologicalEntries.length <= 1) return [];
    return chronologicalEntries.slice(0, -1).reverse().slice(0, 8);
  }, [chronologicalEntries]);

  const mood = activeEntry?.mood ?? message?.mood ?? 'guide';

  const accentHairline =
    mood === 'urgent'
      ? 'linear-gradient(90deg, rgba(251,113,133,0.95) 0%, rgba(251,113,133,0.28) 55%, transparent 100%)'
      : mood === 'warning'
        ? 'linear-gradient(90deg, rgba(251,191,36,0.95) 0%, rgba(251,191,36,0.28) 55%, transparent 100%)'
        : mood === 'praise' || isSpeaking
          ? 'linear-gradient(90deg, rgba(52,211,153,0.95) 0%, rgba(52,211,153,0.28) 55%, transparent 100%)'
          : 'linear-gradient(90deg, rgba(56,189,248,0.92) 0%, rgba(56,189,248,0.24) 55%, transparent 100%)';

  const moodTextClass =
    mood === 'urgent'
      ? 'text-rose-300'
      : mood === 'warning'
        ? 'text-amber-300'
        : mood === 'praise'
          ? 'text-emerald-300'
          : 'text-sky-300';

  const avatarRingClass = isSpeaking
    ? 'ring-2 ring-emerald-400/85'
    : mood === 'urgent'
      ? 'ring-1 ring-rose-400/75'
      : mood === 'warning'
        ? 'ring-1 ring-amber-400/70'
        : mood === 'praise'
          ? 'ring-1 ring-emerald-400/65'
          : 'ring-1 ring-white/20';

  const ratingColorClass = !defensiveRating
    ? 'text-slate-400'
    : defensiveRating.normalized >= 0.72
      ? 'text-emerald-300'
      : defensiveRating.normalized >= 0.45
        ? 'text-amber-300'
        : 'text-rose-300';

  const liveText =
    activeEntry?.text ??
    'Arranca suavemente pela faixa da direita para receber orientações em tempo real do Código de Estrada.';

  // MOBILE-NATIVE DOCKED BANNER
  if (mobileCompact) {
    return (
      <aside
        aria-label="Instrutor Carlos"
        className="w-full pointer-events-auto select-none rounded-xl border border-white/12 shadow-[0_10px_28px_rgba(0,0,0,0.42)] backdrop-blur-xl overflow-hidden"
        style={{ backgroundColor: 'rgba(9, 14, 24, 0.86)' }}
      >
        <div
          aria-hidden="true"
          className="h-[1.5px] w-full"
          style={{ backgroundImage: accentHairline }}
        />

        <div className="flex items-center gap-2.5 px-2.5 py-1.5">
          {/* Compact 36px Avatar */}
          <div className={`relative w-9 h-9 rounded-xl shrink-0 overflow-hidden bg-slate-900 ${avatarRingClass}`}>
            {!imgFailed ? (
              <img
                src={INSTRUCTOR_AVATAR_URL}
                alt="Instrutor Carlos"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="w-full h-full flex items-center justify-center font-display text-[10px] font-bold text-sky-300">
                IC
              </span>
            )}
            {isSpeaking && (
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 right-0.5 flex items-end gap-[1.5px] px-1 py-0.5 rounded bg-slate-950/85"
              >
                <span className="w-[2px] h-2 bg-emerald-400 rounded-full instructor-eq-bar-1" />
                <span className="w-[2px] h-2.5 bg-emerald-300 rounded-full instructor-eq-bar-2" />
                <span className="w-[2px] h-1.5 bg-emerald-400 rounded-full instructor-eq-bar-3" />
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5 text-[10px] leading-none mb-0.5">
              <span className="font-semibold text-white shrink-0">Instrutor</span>
              <span className="text-white/30">·</span>
              <span className={`font-medium truncate ${isSpeaking ? 'text-emerald-300' : moodTextClass}`}>
                {activeEntry?.actionHint ?? (isSpeaking ? 'A falar' : 'Em tempo real')}
              </span>
            </div>
            <p className="text-[11.5px] leading-snug text-slate-100 line-clamp-2 break-words">
              {liveText}
            </p>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {activeEntry?.signType && (
              <TrafficSignIcon type={activeEntry.signType} size={22} stopText={stopText} />
            )}
            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={voiceEnabled ? 'Silenciar voz' : 'Ativar voz'}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                voiceEnabled ? 'text-emerald-300 bg-white/8' : 'text-slate-400 bg-white/5'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileExpanded((v) => !v)}
              aria-label={mobileExpanded ? 'Recolher histórico' : 'Ver histórico do instrutor'}
              className="p-1.5 rounded-lg bg-white/5 text-slate-300 cursor-pointer"
            >
              {mobileExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {mobileExpanded && (
          <div className="border-t border-white/10 px-3 py-2 max-h-[150px] overflow-y-auto space-y-2 bg-slate-950/70">
            {chronologicalEntries.slice(-6).reverse().map((entry) => (
              <div key={entry.id} className="text-[11px] leading-snug text-slate-200">
                <span className="font-mono-num text-[10px] text-slate-400 mr-1.5">
                  {formatElapsed(entry.spokenAtSec)}
                </span>
                <span>{entry.text}</span>
              </div>
            ))}
            <div className="pt-1 border-t border-white/8 flex justify-end">
              <button
                type="button"
                onClick={onHide}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] text-slate-400 hover:text-white cursor-pointer"
              >
                <EyeOff className="w-3 h-3" />
                Ocultar instrutor
              </button>
            </div>
          </div>
        )}
      </aside>
    );
  }

  // DESKTOP MODERN CO-PILOT HUD CARD (Docked cleanly off the road — zero nested cards, zero pills, zero duplicate labels)
  return (
    <aside
      aria-label="Instrutor Carlos"
      className="w-full pointer-events-auto select-none rounded-2xl border border-white/12 shadow-[0_14px_38px_rgba(0,0,0,0.44)] backdrop-blur-xl overflow-hidden transition-all duration-200"
      style={{
        background:
          'linear-gradient(160deg, rgba(9, 14, 24, 0.86) 0%, rgba(12, 18, 30, 0.78) 100%)',
      }}
    >
      {/* Razor-thin semantic accent hairline along top edge */}
      <div
        aria-hidden="true"
        className="h-[1.5px] w-full transition-all duration-300"
        style={{ backgroundImage: accentHairline }}
      />

      {/* Sleek Co-Pilot Header */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        {/* Modern Rounded-XL Portrait with subtle audio equalizer when speaking */}
        <div
          className={`relative shrink-0 overflow-hidden bg-slate-900 transition-all duration-200 ${
            collapsed ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl'
          } ${avatarRingClass}`}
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
            <span className="w-full h-full flex items-center justify-center font-display text-[11px] font-bold text-sky-300">
              IC
            </span>
          )}
          {isSpeaking && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 right-0.5 flex items-end gap-[1.5px] px-1 py-[2px] rounded bg-slate-950/85"
            >
              <span className="w-[2px] h-2 bg-emerald-400 rounded-full instructor-eq-bar-1" />
              <span className="w-[2px] h-2.5 bg-emerald-300 rounded-full instructor-eq-bar-2" />
              <span className="w-[2px] h-1.5 bg-emerald-400 rounded-full instructor-eq-bar-3" />
            </span>
          )}
        </div>

        {/* Identity + clean unboxed inline rating/status */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[12.5px] font-semibold text-white tracking-tight whitespace-nowrap">
              Instrutor Carlos
            </span>
            {defensiveRating && !collapsed && (
              <>
                <span aria-hidden="true" className="text-white/25 text-[11px]">
                  ·
                </span>
                <span
                  title={`Avaliação defensiva: ${defensiveRating.label}`}
                  className={`text-[11px] font-medium truncate ${ratingColorClass}`}
                >
                  {defensiveRating.label}
                </span>
              </>
            )}
          </div>

          {collapsed ? (
            <p className="text-[11px] text-slate-300 truncate leading-tight mt-0.5">
              {activeEntry?.actionHint ?? liveText}
            </p>
          ) : (
            <div className="flex items-center gap-1.5 text-[10.5px] leading-none mt-1 text-slate-400">
              {isSpeaking ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  A falar agora
                </span>
              ) : (
                <span>Co-Piloto · Código de Estrada</span>
              )}
              {activeEntry && (
                <>
                  <span aria-hidden="true" className="text-white/20">
                    ·
                  </span>
                  <span className="font-mono-num text-slate-400/90">
                    {formatElapsed(activeEntry.spokenAtSec)}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Minimal Action Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleVoice}
            title={voiceEnabled ? 'Silenciar voz' : 'Ativar voz'}
            aria-label={voiceEnabled ? 'Silenciar voz do instrutor' : 'Ativar voz do instrutor'}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              voiceEnabled
                ? 'text-emerald-300 hover:bg-emerald-400/12'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expandir orientações' : 'Minimizar para barra compacta'}
            aria-label={collapsed ? 'Expandir painel do instrutor' : 'Minimizar painel do instrutor'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onHide}
            title="Ocultar instrutor"
            aria-label="Ocultar instrutor"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle voice fallback notice if active */}
      {!collapsed && voiceError && voiceEnabled && (
        <div className="px-3.5 py-1.5 border-t border-amber-400/15 bg-amber-500/10 text-[10.5px] text-amber-200 leading-snug">
          {voiceError}
        </div>
      )}

      {/* Expanded Active Guidance Body — clean single-surface typography */}
      {!collapsed && (
        <div className="border-t border-white/8 px-3.5 py-3">
          <div
            key={activeEntry?.id ?? 'idle'}
            aria-live="polite"
            className="instructor-rise-in flex items-start gap-3"
          >
            {activeEntry?.signType && (
              <div className="shrink-0 mt-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
                <TrafficSignIcon type={activeEntry.signType} size={30} stopText={stopText} />
              </div>
            )}

            <p className="min-w-0 flex-1 text-[13px] leading-[1.48] text-slate-50 font-medium whitespace-normal break-words tracking-[0.005em] select-text">
              {liveText}
            </p>
          </div>

          {/* Single clean footer row: Action Hint (once!) + On-demand History Toggle */}
          {(activeEntry?.actionHint || previousEntries.length > 0) && (
            <div className="mt-2.5 pt-2 border-t border-white/8 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 text-[11px] leading-snug">
                {activeEntry?.actionHint && (
                  <>
                    {mood === 'praise' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : mood === 'urgent' || mood === 'warning' ? (
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          mood === 'urgent' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      />
                    ) : (
                      <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    )}
                    <span className={`${moodTextClass} font-medium truncate tabular-nums`}>
                      {activeEntry.actionHint}
                    </span>
                  </>
                )}
              </div>

              {previousEntries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-expanded={historyOpen}
                  className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium text-slate-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                >
                  <History className="w-3 h-3" />
                  <span className="tabular-nums">
                    {historyOpen ? 'Ocultar' : `Histórico (${previousEntries.length})`}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Expandable Recent Instructions Timeline (collapsed by default for zero clutter) */}
          {historyOpen && previousEntries.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-white/8 max-h-[136px] overflow-y-auto overscroll-contain space-y-2 pr-1">
              {previousEntries.map((entry) => (
                <div key={entry.id} className="flex items-start gap-2 text-[11.5px] leading-snug">
                  <span className="font-mono-num text-[10px] text-slate-500 mt-0.5 shrink-0">
                    {formatElapsed(entry.spokenAtSec)}
                  </span>
                  <p className="text-slate-300/90 min-w-0 flex-1 break-words">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
