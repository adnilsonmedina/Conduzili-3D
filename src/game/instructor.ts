import { speedToSignType } from './countries';
import type {
  ActiveManeuver,
  CountryCodeConfig,
  DrivingSessionMode,
  HudSnapshot,
  RoadContext,
  RouteDefinition,
  SignType,
} from './types';

export type InstructorMood = 'guide' | 'praise' | 'warning' | 'urgent';

export interface InstructorMessage {
  id: string;
  text: string;
  actionHint: string;
  mood: InstructorMood;
  signType?: SignType;
}

/**
 * 4-Tier Cockpit Voice Arbitration Priority (prevents mid-sentence cutoffs!):
 * - LOW (1): Praise, routine guided coaching, overtaking opportunity tips
 * - NORMAL (2): Vertical sign explanations, pavement markings, road changes
 * - HIGH (3): Upcoming mandatory checkpoints, speed/lights warnings, minor/medium faults
 * - EMERGENCY (4): Immediate life-safety hazards (red light, pedestrian, STOP line, off-road, grave/very grave faults)
 */
enum SpeechPriority {
  LOW = 1,
  NORMAL = 2,
  HIGH = 3,
  EMERGENCY = 4,
}

interface EmitOptions {
  priority?: SpeechPriority;
  roadContext?: RoadContext;
  isStillValid?: (hud: HudSnapshot) => boolean;
  /** Optional world Z target so actionHint displays live ticking real-time distance in meters */
  liveTargetZ?: number;
}

interface LiveMessageTracker {
  baseActionHint: string;
  targetZ?: number;
  isStillValid?: (hud: HudSnapshot) => boolean;
}

interface PendingFeedback {
  text: string;
  actionHint: string;
  mood: InstructorMood;
  signType?: SignType;
  priority: SpeechPriority;
  createdAtMs: number;
  expiresMs: number;
}

const MAX_CLIENT_AUDIO_CACHE = 64;
/** Natural human breathing pause between consecutive spoken instructions (ms) */
const MIN_SENTENCE_GAP_MS = 450;
/** Minimum dwell time when voice is muted/off so written cards remain readable */
const SILENT_CARD_DWELL_MS = 2600;
/** Watchdog timeout in case browser speechSynthesis drops its onend callback */
const SPEECH_WATCHDOG_MS = 13500;

/**
 * Proactive & reactive Driving Instructor ("Instrutor Carlos").
 * Professional 4-tier speech arbitration guarantees Carlos finishes every sentence cleanly
 * (zero mid-sentence cutoffs except genuine safety emergencies), bundles nearby road signs
 * naturally, never mentions alphanumeric sign codes, and grounds every rule exclusively
 * in the Traffic Code (Código de Estrada).
 */
export class DrivingInstructor {
  private spokenKeys = new Set<string>();
  private lastEventId: string | null = null;
  private lastSpeedingAdviceAt = -99;
  private lastLightsAdviceAt = -99;
  private lastOvertakeCueAt = -99;
  private lastRoadContext: RoadContext = 'main';
  private lastRoadSwitchAt = -99;
  private lastSideSignKey = '';
  private lastManeuver: ActiveManeuver = 'cruising';
  private maneuverFinishedAt = -99;
  private waitingAtRedLight = false;
  private latestHud: HudSnapshot | null = null;
  private msgSeq = 0;
  private currentMessage: InstructorMessage | null = null;
  private liveMessageTracker: LiveMessageTracker | null = null;
  private voiceEnabled = true;
  private muted = false;
  private isSpeaking = false;
  private sessionMode: DrivingSessionMode = 'exam';
  private lastReverseCueAt = -99;
  private lastPostFineCueAt = -99;
  private lastGuidedCoachAt = -99;
  private lastPavementLineKind: 'solid' | 'dashed' | 'double_solid' | null = null;
  private blinkerLeftOnSince: number | null = null;
  private blinkerRightOnSince: number | null = null;
  private guidedCoachCycle = 0;
  private speechLang = 'pt-PT';
  private onSpeakStateChange?: (speaking: boolean) => void;
  private onVoiceError?: (message: string | null) => void;

  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private pendingAbort: AbortController | null = null;
  private speakRequestSeq = 0;
  private audioDataCache = new Map<string, ArrayBuffer>();
  private neuralBlockedUntil = 0;
  private neuralQuotaNotice: string | null = null;

  // Speech Arbitration State
  private speechBusy = false;
  private activePriority: SpeechPriority = SpeechPriority.LOW;
  private activeSpokenText: string | null = null;
  private activeUtteranceValid?: (hud: HudSnapshot) => boolean;
  private activeUtteranceFetching = false;
  private speechFinishedAtMs = 0;
  private lastSilentEmitAtMs = 0;
  private pendingFeedback: PendingFeedback | null = null;
  private fetchDeadlineTimer: number | null = null;
  private speechWatchdogTimer: number | null = null;
  private replayOverrideAudio = false;
  private activeWatchdogMs = SPEECH_WATCHDOG_MS;

  constructor(
    onSpeakStateChange?: (speaking: boolean) => void,
    onVoiceError?: (message: string | null) => void,
  ) {
    this.onSpeakStateChange = onSpeakStateChange;
    this.onVoiceError = onVoiceError;
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.audioCtx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public unlockAudio(): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore unlock errors
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) this.stopSpeech();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopSpeech();
  }

  public setSessionMode(mode: DrivingSessionMode): void {
    this.sessionMode = mode;
  }

  public reset(): void {
    this.spokenKeys.clear();
    this.lastEventId = null;
    this.lastSpeedingAdviceAt = -99;
    this.lastLightsAdviceAt = -99;
    this.lastOvertakeCueAt = -99;
    this.lastReverseCueAt = -99;
    this.lastPostFineCueAt = -99;
    this.lastGuidedCoachAt = -99;
    this.lastPavementLineKind = null;
    this.blinkerLeftOnSince = null;
    this.blinkerRightOnSince = null;
    this.guidedCoachCycle = 0;
    this.lastRoadContext = 'main';
    this.lastRoadSwitchAt = -99;
    this.lastSideSignKey = '';
    this.lastManeuver = 'cruising';
    this.maneuverFinishedAt = -99;
    this.waitingAtRedLight = false;
    this.latestHud = null;
    this.currentMessage = null;
    this.liveMessageTracker = null;
    this.pendingFeedback = null;
    this.speechFinishedAtMs = 0;
    this.lastSilentEmitAtMs = 0;
    this.stopSpeech();
  }

  public dispose(): void {
    this.stopSpeech();
    this.audioDataCache.clear();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private clearTimers(): void {
    if (this.fetchDeadlineTimer !== null) {
      window.clearTimeout(this.fetchDeadlineTimer);
      this.fetchDeadlineTimer = null;
    }
    if (this.speechWatchdogTimer !== null) {
      window.clearTimeout(this.speechWatchdogTimer);
      this.speechWatchdogTimer = null;
    }
  }

  private armWatchdog(reqId: number): void {
    if (this.speechWatchdogTimer !== null) {
      window.clearTimeout(this.speechWatchdogTimer);
    }
    const timeoutMs = this.activeWatchdogMs;
    this.speechWatchdogTimer = window.setTimeout(() => {
      this.speechWatchdogTimer = null;
      if (reqId === this.speakRequestSeq && this.speechBusy) {
        this.finishCurrentUtterance(reqId);
      }
    }, timeoutMs);
  }

  private cancelActivePlaybackOnly(): void {
    this.speakRequestSeq++;
    this.speechBusy = false;
    this.replayOverrideAudio = false;
    this.activeWatchdogMs = SPEECH_WATCHDOG_MS;
    this.activePriority = SpeechPriority.LOW;
    this.activeSpokenText = null;
    this.activeUtteranceValid = undefined;
    this.activeUtteranceFetching = false;
    this.clearTimers();

    if (this.pendingAbort) {
      this.pendingAbort.abort();
      this.pendingAbort = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Ignore already-stopped source errors
      }
      this.activeSource = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.onplay = null;
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
      } catch {
        // Ignore audio stop errors
      }
      this.activeAudio = null;
    }
    if (this.activeUtterance) {
      this.activeUtterance.onstart = null;
      this.activeUtterance.onend = null;
      this.activeUtterance.onerror = null;
      this.activeUtterance = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore speechSynthesis cancel errors
      }
    }
    this.setSpeaking(false);
  }

  public stopSpeech(): void {
    this.pendingFeedback = null;
    this.cancelActivePlaybackOnly();
  }

  /**
   * Integrates calibrated System-1 Decision Engine (Laya / Gemini Decisions) real-time coaching
   * cleanly into Carlos's 4-tier speech arbitration so it NEVER interrupts active speech unless
   * flagged as an immediate safety emergency.
   */
  public deliverDecisionCoaching(
    text: string,
    actionHint: string,
    mood: InstructorMood,
    signType?: SignType,
    urgent = false,
  ): InstructorMessage | null {
    const priority = urgent
      ? SpeechPriority.EMERGENCY
      : mood === 'warning'
        ? SpeechPriority.HIGH
        : SpeechPriority.NORMAL;

    if (!this.canEmitNow(priority)) {
      return null;
    }
    if (this.currentMessage?.text === text) {
      return null;
    }
    return this.emit(text, actionHint, mood, signType, {
      priority,
      roadContext: this.lastRoadContext,
    });
  }

  private finishCurrentUtterance(reqId: number): void {
    if (reqId !== this.speakRequestSeq) return;
    this.clearTimers();
    this.speechBusy = false;
    this.activePriority = SpeechPriority.LOW;
    this.activeSpokenText = null;
    this.activeUtteranceValid = undefined;
    this.activeUtteranceFetching = false;
    this.speechFinishedAtMs = performance.now();
    this.setSpeaking(false);
  }

  private setSpeaking(val: boolean): void {
    if (this.isSpeaking !== val) {
      this.isSpeaking = val;
      this.onSpeakStateChange?.(val);
    }
  }

  /**
   * Professional Speech Arbitration Gate:
   * - Never interrupts an active sentence mid-word unless a Tier-4 EMERGENCY occurs
   *   while speaking a lower-priority instruction.
   * - Enforces a natural 450ms human breathing pause between consecutive instructions.
   * - When muted/voice-off, enforces a 2.6s reading dwell for non-emergency text cards.
   */
  private canEmitNow(priority: SpeechPriority): boolean {
    const now = performance.now();
    const audioActive = this.voiceEnabled && !this.muted;

    if (!audioActive) {
      if (priority >= SpeechPriority.EMERGENCY) return true;
      return now - this.lastSilentEmitAtMs >= SILENT_CARD_DWELL_MS;
    }

    if (this.speechBusy) {
      // ONLY genuine safety emergencies can interrupt a lower-priority active sentence!
      return priority >= SpeechPriority.EMERGENCY && this.activePriority < SpeechPriority.EMERGENCY;
    }

    if (priority < SpeechPriority.EMERGENCY && now - this.speechFinishedAtMs < MIN_SENTENCE_GAP_MS) {
      return false;
    }

    return true;
  }

  private rememberAudioData(cacheKey: string, data: ArrayBuffer): void {
    if (this.audioDataCache.has(cacheKey)) {
      this.audioDataCache.delete(cacheKey);
    } else if (this.audioDataCache.size >= MAX_CLIENT_AUDIO_CACHE) {
      const oldest = this.audioDataCache.keys().next().value;
      if (oldest) {
        this.audioDataCache.delete(oldest);
      }
    }
    this.audioDataCache.set(cacheKey, data);
  }

  private pickBestPortugueseVoice(preferredLang: string): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    const targetLocale = preferredLang === 'pt-BR' ? 'pt-br' : 'pt-pt';
    let best: SpeechSynthesisVoice | null = null;
    let bestScore = -1;

    for (const v of voices) {
      const vLang = (v.lang || '').toLowerCase().replace('_', '-');
      if (!vLang.startsWith('pt')) continue;

      let score = 10;
      if (vLang === targetLocale) score += 20;
      else if (targetLocale === 'pt-pt' && vLang === 'pt-br') score += 8;

      const name = (v.name || '').toLowerCase();
      if (name.includes('natural') || name.includes('neural') || name.includes('online')) score += 25;
      if (name.includes('google') || name.includes('microsoft')) score += 15;
      if (
        name.includes('duarte') ||
        name.includes('cristiano') ||
        name.includes('antonio') ||
        name.includes('daniel') ||
        name.includes('joaquim')
      ) {
        score += 12;
      }
      if (!v.localService) score += 6;

      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }

    return best;
  }

  private speakWithBrowserFallback(
    text: string,
    lang: string,
    mood: InstructorMood,
    reqId: number,
  ): void {
    const canPlay = this.replayOverrideAudio || (this.voiceEnabled && !this.muted);
    if (reqId !== this.speakRequestSeq || !canPlay) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.finishCurrentUtterance(reqId);
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(text);
      const voice = this.pickBestPortugueseVoice(lang);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = lang === 'pt-BR' ? 'pt-BR' : 'pt-PT';
      }

      utterance.volume = 0.96;
      if (mood === 'urgent') {
        utterance.rate = 1.08;
        utterance.pitch = 0.96;
      } else if (mood === 'praise') {
        utterance.rate = 1.04;
        utterance.pitch = 1.0;
      } else {
        utterance.rate = 1.04;
        utterance.pitch = 0.96;
      }

      this.activeUtterance = utterance;
      this.armWatchdog(reqId);

      utterance.onstart = () => {
        if (reqId === this.speakRequestSeq) {
          this.setSpeaking(true);
        }
      };
      utterance.onend = () => {
        if (this.activeUtterance === utterance) {
          this.activeUtterance = null;
          this.finishCurrentUtterance(reqId);
        }
      };
      utterance.onerror = () => {
        if (this.activeUtterance === utterance) {
          this.activeUtterance = null;
          this.finishCurrentUtterance(reqId);
        }
      };

      synth.speak(utterance);
    } catch {
      this.finishCurrentUtterance(reqId);
    }
  }

  private async playWavBuffer(rawData: ArrayBuffer, reqId: number): Promise<void> {
    const canPlay = this.replayOverrideAudio || (this.voiceEnabled && !this.muted);
    if (reqId !== this.speakRequestSeq || !canPlay) return;

    const ctx = this.ensureAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const decoded = await ctx.decodeAudioData(rawData.slice(0));
        if (reqId !== this.speakRequestSeq || (!this.replayOverrideAudio && (!this.voiceEnabled || this.muted))) return;

        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = 1.0;
        source.buffer = decoded;
        source.connect(gain);
        gain.connect(ctx.destination);

        this.activeSource = source;
        this.onVoiceError?.(null);
        this.setSpeaking(true);
        this.armWatchdog(reqId);

        source.onended = () => {
          if (this.activeSource === source) {
            this.activeSource = null;
            this.finishCurrentUtterance(reqId);
          }
          try {
            source.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };

        source.start(0);
        return;
      } catch {
        // Fall through to HTMLAudioElement fallback
      }
    }

    if (reqId !== this.speakRequestSeq || (!this.replayOverrideAudio && (!this.voiceEnabled || this.muted))) return;

    const blobUrl = URL.createObjectURL(new Blob([rawData], { type: 'audio/wav' }));
    const audio = new Audio(blobUrl);
    audio.volume = 0.98;
    this.activeAudio = audio;
    this.armWatchdog(reqId);

    const cleanupUrl = () => URL.revokeObjectURL(blobUrl);
    audio.onplay = () => {
      if (reqId === this.speakRequestSeq) {
        this.onVoiceError?.(null);
        this.setSpeaking(true);
      }
    };
    audio.onended = () => {
      cleanupUrl();
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.finishCurrentUtterance(reqId);
      }
    };
    audio.onerror = () => {
      cleanupUrl();
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.finishCurrentUtterance(reqId);
      }
    };

    audio.play().catch(() => {
      cleanupUrl();
      if (this.activeAudio === audio) {
        this.activeAudio = null;
        this.finishCurrentUtterance(reqId);
      }
    });
  }

  /**
   * Direct voice-over playback for 3D Replay mode: speaks the instructor's error explanation
   * and correction advice immediately using Instrutor Carlos's neural/browser Portuguese voice.
   */
  public speakReplayCoaching(
    text: string,
    lang: string,
    mood: InstructorMood = 'warning',
  ): void {
    if (!text.trim() || typeof window === 'undefined') return;
    this.speechLang = lang || this.speechLang || 'pt-PT';
    this.cancelActivePlaybackOnly();
    this.replayOverrideAudio = true;
    this.activeWatchdogMs = Math.max(SPEECH_WATCHDOG_MS, Math.min(36000, text.length * 105));
    this.speakInternal(text, mood, SpeechPriority.EMERGENCY, undefined, true);
  }

  private speak(text: string, mood: InstructorMood, priority: SpeechPriority, opts?: EmitOptions): void {
    this.replayOverrideAudio = false;
    this.activeWatchdogMs = SPEECH_WATCHDOG_MS;
    this.speakInternal(text, mood, priority, opts, false);
  }

  private speakInternal(
    text: string,
    mood: InstructorMood,
    priority: SpeechPriority,
    opts?: EmitOptions,
    bypassAudioGuard = false,
  ): void {
    if (!bypassAudioGuard && (!this.voiceEnabled || this.muted)) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;

    const lang = this.speechLang || 'pt-PT';
    if (!bypassAudioGuard && this.activeSpokenText === text && this.speechBusy) return;

    // Only called when canEmitNow(priority) already approved emission (either idle or Tier-4 emergency preempt)
    if (this.speechBusy) {
      this.cancelActivePlaybackOnly();
      if (bypassAudioGuard) {
        this.replayOverrideAudio = true;
        this.activeWatchdogMs = Math.max(SPEECH_WATCHDOG_MS, Math.min(36000, text.length * 105));
      }
    }

    this.speechBusy = true;
    this.activePriority = priority;
    this.activeSpokenText = text;
    this.activeUtteranceValid = opts?.isStillValid;
    const reqId = ++this.speakRequestSeq;
    const cacheKey = `${lang}|${mood}|${text}`;

    // Instant 0ms playback when cached!
    const cachedData = this.audioDataCache.get(cacheKey);
    if (cachedData) {
      this.activeUtteranceFetching = false;
      void this.playWavBuffer(cachedData, reqId);
      return;
    }

    // If neural TTS quota was recently exhausted, use browser voice immediately without spamming 429s
    if (Date.now() < this.neuralBlockedUntil) {
      this.activeUtteranceFetching = false;
      if (this.neuralQuotaNotice) {
        this.onVoiceError?.(this.neuralQuotaNotice);
      }
      this.speakWithBrowserFallback(text, lang, mood, reqId);
      return;
    }

    // Tight real-time deadline so voice starts right alongside the written card while still caching neural WAV
    this.activeUtteranceFetching = true;
    let fellBackToBrowser = false;
    const deadlineMs = mood === 'urgent' ? 300 : mood === 'warning' ? 420 : 560;

    if (this.fetchDeadlineTimer !== null) {
      window.clearTimeout(this.fetchDeadlineTimer);
    }
    this.fetchDeadlineTimer = window.setTimeout(() => {
      this.fetchDeadlineTimer = null;
      if (reqId !== this.speakRequestSeq || !this.activeUtteranceFetching) return;
      this.activeUtteranceFetching = false;
      if (opts?.isStillValid && this.latestHud && !opts.isStillValid(this.latestHud)) {
        this.finishCurrentUtterance(reqId);
        return;
      }
      fellBackToBrowser = true;
      this.speakWithBrowserFallback(text, lang, mood, reqId);
    }, deadlineMs);

    const controller = new AbortController();
    this.pendingAbort = controller;

    void (async () => {
      try {
        const res = await fetch('/api/instructor/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, mood, speechLang: lang }),
          signal: controller.signal,
        });

        if (!res.ok) {
          let errText = 'Voz neural indisponível · a usar voz do navegador.';
          let retryAfterSec = 600;
          let errCode = '';
          try {
            const payload = (await res.json()) as {
              code?: string;
              retryAfterSec?: number;
              error?: string;
            };
            if (payload?.error) errText = payload.error;
            if (payload?.code) errCode = payload.code;
            if (typeof payload?.retryAfterSec === 'number' && payload.retryAfterSec > 0) {
              retryAfterSec = payload.retryAfterSec;
            }
          } catch {
            // Keep default error message
          }

          if (res.status === 429 || errCode === 'QUOTA_EXHAUSTED') {
            const cooldownMs = Math.min(Math.max(retryAfterSec * 1000, 60_000), 15 * 60_000);
            this.neuralBlockedUntil = Date.now() + cooldownMs;
            this.neuralQuotaNotice = errText;
          }

          if (reqId === this.speakRequestSeq && !fellBackToBrowser) {
            if (this.fetchDeadlineTimer !== null) {
              window.clearTimeout(this.fetchDeadlineTimer);
              this.fetchDeadlineTimer = null;
            }
            this.activeUtteranceFetching = false;
            this.onVoiceError?.(errText);
            if (opts?.isStillValid && this.latestHud && !opts.isStillValid(this.latestHud)) {
              this.finishCurrentUtterance(reqId);
            } else {
              this.speakWithBrowserFallback(text, lang, mood, reqId);
            }
          }
          return;
        }

        const rawData = await res.arrayBuffer();
        this.neuralQuotaNotice = null;
        this.rememberAudioData(cacheKey, rawData);

        if (fellBackToBrowser || reqId !== this.speakRequestSeq) return;

        if (this.fetchDeadlineTimer !== null) {
          window.clearTimeout(this.fetchDeadlineTimer);
          this.fetchDeadlineTimer = null;
        }
        this.activeUtteranceFetching = false;

        if (opts?.isStillValid && this.latestHud && !opts.isStillValid(this.latestHud)) {
          this.finishCurrentUtterance(reqId);
          return;
        }

        await this.playWavBuffer(rawData, reqId);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (reqId === this.speakRequestSeq && !fellBackToBrowser) {
          if (this.fetchDeadlineTimer !== null) {
            window.clearTimeout(this.fetchDeadlineTimer);
            this.fetchDeadlineTimer = null;
          }
          this.activeUtteranceFetching = false;
          this.onVoiceError?.('Sem ligação à voz neural · a usar voz do navegador.');
          if (opts?.isStillValid && this.latestHud && !opts.isStillValid(this.latestHud)) {
            this.finishCurrentUtterance(reqId);
          } else {
            this.speakWithBrowserFallback(text, lang, mood, reqId);
          }
        }
      } finally {
        if (this.pendingAbort === controller) {
          this.pendingAbort = null;
        }
      }
    })();
  }

  private emit(
    text: string,
    actionHint: string,
    mood: InstructorMood,
    signType?: SignType,
    opts?: EmitOptions,
  ): InstructorMessage {
    const priority =
      opts?.priority ??
      (mood === 'urgent'
        ? SpeechPriority.EMERGENCY
        : mood === 'warning'
          ? SpeechPriority.HIGH
          : mood === 'praise'
            ? SpeechPriority.LOW
            : SpeechPriority.NORMAL);

    this.msgSeq++;
    this.lastSilentEmitAtMs = performance.now();

    const initialHint =
      opts?.liveTargetZ !== undefined && this.latestHud
        ? this.formatLiveHint(actionHint, this.latestHud.carZ - opts.liveTargetZ)
        : actionHint;

    const msg: InstructorMessage = {
      id: `inst-${this.msgSeq}`,
      text,
      actionHint: initialHint,
      mood,
      signType,
    };
    this.currentMessage = msg;
    this.liveMessageTracker =
      opts?.liveTargetZ !== undefined || opts?.isStillValid
        ? {
            baseActionHint: actionHint,
            targetZ: opts.liveTargetZ,
            isStillValid: opts.isStillValid,
          }
        : null;
    this.speak(text, mood, priority, opts);
    return msg;
  }

  private formatLiveHint(baseHint: string, distM: number): string {
    const rounded = Math.round(distM);
    if (rounded > 5) return `${baseHint} · ${rounded} m`;
    if (rounded >= -6) return `${baseHint} · Agora`;
    return `${baseHint} · Concluído`;
  }

  /**
   * Marks companion vertical signs belonging to the same nearby road cluster as already covered
   * so Carlos never spams 3 separate lectures for signs placed 16m apart!
   */
  private markCoveredClusterSigns(
    route: RouteDefinition,
    centerZ: number,
    coveredTypes: SignType[],
    radiusM = 46,
  ): void {
    for (const sign of route.signs) {
      if (Math.abs(sign.z - centerZ) <= radiusM && coveredTypes.includes(sign.type)) {
        this.spokenKeys.add(`guided_sign_${sign.id}`);
      }
    }
  }

  public evaluate(
    hud: HudSnapshot,
    route: RouteDefinition,
    country: CountryCodeConfig,
  ): InstructorMessage | null {
    this.latestHud = hud;

    if (hud.phase !== 'driving') {
      return this.currentMessage;
    }

    this.speechLang = country.speechLang || 'pt-PT';
    const sp = country.speeds;
    const carZ = hud.carZ;
    const isGuided = hud.sessionMode === 'guided' || this.sessionMode === 'guided';

    // Only cancel an UNSTARTED in-flight fetch if the checkpoint already became obsolete.
    // Once audio has actually started playing, NEVER cut Carlos off mid-sentence!
    if (
      this.activeUtteranceFetching &&
      this.activeUtteranceValid &&
      !this.activeUtteranceValid(hud)
    ) {
      this.cancelActivePlaybackOnly();
    }

    // Live-ticking real-time distance update on the current HUD card (strictly synced to carZ!)
    if (this.currentMessage && this.liveMessageTracker?.targetZ !== undefined) {
      const liveDist = carZ - this.liveMessageTracker.targetZ;
      const refreshedHint = this.formatLiveHint(this.liveMessageTracker.baseActionHint, liveDist);
      if (refreshedHint !== this.currentMessage.actionHint) {
        this.currentMessage = {
          ...this.currentMessage,
          actionHint: refreshedHint,
        };
      }
    }

    // Track maneuver completion
    if (hud.activeManeuver !== this.lastManeuver) {
      if (this.lastManeuver !== 'cruising' && hud.activeManeuver === 'cruising') {
        this.maneuverFinishedAt = hud.elapsedSec;
      }
      this.lastManeuver = hud.activeManeuver;
    }

    // Track continuous blinker duration for guided-mode blinker-off coaching
    if (hud.blinkerLeft) {
      if (this.blinkerLeftOnSince === null) this.blinkerLeftOnSince = hud.elapsedSec;
    } else {
      this.blinkerLeftOnSince = null;
    }
    if (hud.blinkerRight) {
      if (this.blinkerRightOnSince === null) this.blinkerRightOnSince = hud.elapsedSec;
    } else {
      this.blinkerRightOnSince = null;
    }

    // 1. Initial departure briefing (always spoken cleanly at start)
    if (!this.spokenKeys.has('start_briefing')) {
      this.spokenKeys.add('start_briefing');
      const dlSign = speedToSignType(sp.urbanDL);
      const duskExtra = hud.mandatoryLightsActive
        ? ' Liga primeiro os médios na tecla L, porque o Código de Estrada exige luzes ao anoitecer.'
        : '';
      const multiLaneExtra =
        hud.lanesPerDirection === 2
          ? ' Em duas vias por sentido, o Código de Estrada manda circular na via da direita.'
          : '';
      const introText = isGuided
        ? `Bem-vindo à aula guiada! Arranca pela direita até ${sp.urbanDL} quilómetros por hora, porque o Código de Estrada de ${country.name} impõe circular pela direita dentro das localidades.${multiLaneExtra}${duskExtra}`
        : `Vamos iniciar o exame prático de ${country.name}. Arranca pela direita até ${sp.urbanDL} quilómetros por hora, cumprindo a regra geral do Código de Estrada.${multiLaneExtra}${duskExtra}`;
      return this.emit(
        introText,
        `${isGuided ? 'Aula Guiada' : 'Exame Prático'} · Limite urbano ${sp.urbanDL} km/h`,
        'guide',
        dlSign,
        { priority: SpeechPriority.NORMAL },
      );
    }

    // 2. React to newly logged RuleEvent WITHOUT chopping active speech for minor/praise events!
    if (hud.events.length > 0 && hud.events[0].id !== this.lastEventId) {
      const evt = hud.events[0];
      this.lastEventId = evt.id;

      if (evt.severity === 'compliant') {
        const isNotFault = evt.title === 'Colisão sem culpa do condutor';
        const prio = isNotFault ? SpeechPriority.HIGH : SpeechPriority.LOW;
        const praiseText = this.buildPraiseText(evt.signType, evt.title);
        const hint = evt.pointsDelta > 0 ? `${evt.title} (+${evt.pointsDelta} pts)` : evt.title;

        if (this.canEmitNow(prio)) {
          return this.emit(praiseText, hint, 'praise', evt.signType, {
            priority: prio,
            roadContext: hud.roadContext,
          });
        } else if (isNotFault) {
          this.pendingFeedback = {
            text: praiseText,
            actionHint: hint,
            mood: 'praise',
            signType: evt.signType,
            priority: SpeechPriority.HIGH,
            createdAtMs: performance.now(),
            expiresMs: 5000,
          };
        }
        // Routine praise while Carlos is busy speaking: don't cut his current sentence!
      } else {
        const isSevere = evt.severity === 'very_grave' || evt.severity === 'grave';
        const prio = isSevere ? SpeechPriority.EMERGENCY : SpeechPriority.HIGH;
        const correctionText = this.buildCorrectionText(
          evt.signType,
          evt.title,
          evt.detail,
          hud.activeSpeedLimit,
          country,
        );
        const hint = `${evt.title} (${evt.pointsDelta} pts)`;
        const mood: InstructorMood = isSevere ? 'urgent' : 'warning';

        if (this.canEmitNow(prio)) {
          this.pendingFeedback = null;
          return this.emit(correctionText, hint, mood, evt.signType, {
            priority: prio,
            roadContext: hud.roadContext,
          });
        } else {
          // Hold 1-slot pending correction so Carlos finishes his current sentence cleanly, then corrects immediately
          this.pendingFeedback = {
            text: correctionText,
            actionHint: hint,
            mood,
            signType: evt.signType,
            priority: prio,
            createdAtMs: performance.now(),
            expiresMs: 4500,
          };
        }
      }
    }

    // 2a. Deliver any pending correction the moment Carlos finishes his previous sentence (+ breath gap)
    if (this.pendingFeedback) {
      const age = performance.now() - this.pendingFeedback.createdAtMs;
      if (age > this.pendingFeedback.expiresMs) {
        this.pendingFeedback = null;
      } else if (this.canEmitNow(this.pendingFeedback.priority)) {
        const fb = this.pendingFeedback;
        this.pendingFeedback = null;
        return this.emit(fb.text, fb.actionHint, fb.mood, fb.signType, {
          priority: fb.priority,
          roadContext: hud.roadContext,
        });
      }
    }

    // 2b. Track road context changes (never interrupts active speech unless off-road emergency!)
    if (hud.roadContext !== this.lastRoadContext) {
      const prevRoad = this.lastRoadContext;
      this.lastRoadContext = hud.roadContext;
      const switchedOffMain =
        (prevRoad === 'main' || prevRoad === 'roundabout') &&
        hud.roadContext !== 'main' &&
        hud.roadContext !== 'roundabout';
      const switchedBetweenRoads =
        !(prevRoad === 'main' && hud.roadContext === 'roundabout') &&
        !(prevRoad === 'roundabout' && hud.roadContext === 'main');

      if (switchedBetweenRoads) {
        this.lastSideSignKey = '';
      }

      if (hud.roadContext === 'offroad' && this.canEmitNow(SpeechPriority.EMERGENCY)) {
        this.lastRoadSwitchAt = hud.elapsedSec;
        return this.emit(
          'Reduz já e regressa à faixa de rodagem, porque o Código de Estrada proíbe circular fora da via ou sobre passeios reservados a peões.',
          'Fora da via · Regressar à faixa de rodagem',
          'urgent',
          undefined,
          {
            priority: SpeechPriority.EMERGENCY,
            roadContext: 'offroad',
            isStillValid: (live) => live.roadContext === 'offroad',
          },
        );
      }

      if (
        switchedBetweenRoads &&
        hud.elapsedSec - this.lastRoadSwitchAt > 3.5 &&
        this.canEmitNow(SpeechPriority.NORMAL)
      ) {
        this.lastRoadSwitchAt = hud.elapsedSec;
        const targetCtx = hud.roadContext;
        if (hud.roadContext === 'side_east' || hud.roadContext === 'side_west') {
          const dirLabel = hud.roadContext === 'side_east' ? 'este' : 'oeste';
          return this.emit(
            `Entraste na rua lateral ${dirLabel}: mantém a direita até ${sp.urbanDL} quilómetros por hora, conforme o limite urbano do Código de Estrada.`,
            `Rua Lateral · Limite ${sp.urbanDL} km/h`,
            'guide',
            speedToSignType(sp.urbanDL),
            {
              priority: SpeechPriority.NORMAL,
              roadContext: targetCtx,
              isStillValid: (live) => live.roadContext === targetCtx,
            },
          );
        }
        if (hud.roadContext === 'ring_east' || hud.roadContext === 'ring_west') {
          const dirLabel = hud.roadContext === 'ring_east' ? 'este' : 'oeste';
          return this.emit(
            `Entraste na avenida paralela ${dirLabel}: circula pela direita até ${sp.urbanDL} quilómetros por hora, respeitando o limite urbano do Código de Estrada.`,
            `Avenida Paralela · Limite ${sp.urbanDL} km/h`,
            'guide',
            speedToSignType(sp.urbanDL),
            {
              priority: SpeechPriority.NORMAL,
              roadContext: targetCtx,
              isStillValid: (live) => live.roadContext === targetCtx,
            },
          );
        }
        if (hud.roadContext === 'main' && !switchedOffMain && prevRoad !== 'roundabout') {
          return this.emit(
            `Regressaste à avenida principal: alinha na faixa direita até ${hud.activeSpeedLimit} quilómetros por hora, cumprindo a regra do Código de Estrada.`,
            `Avenida Principal · Limite ${hud.activeSpeedLimit} km/h`,
            'guide',
            speedToSignType(hud.activeSpeedLimit),
            {
              priority: SpeechPriority.NORMAL,
              roadContext: 'main',
              isStillValid: (live) => live.roadContext === 'main',
            },
          );
        }
      }
    }

    // 3. TIER-4 IMMEDIATE SAFETY MANEUVERS (Can preempt lower-priority speech ONLY when truly urgent!)
    if (hud.activeManeuver !== 'cruising') {
      if (hud.activeManeuver === 'stop_line') {
        const stopBucket = `${hud.roadContext}_${Math.round(carZ / 35)}`;
        if (
          !this.spokenKeys.has(`stop_hold_${stopBucket}`) &&
          hud.speedKmh > 2 &&
          this.canEmitNow(SpeechPriority.EMERGENCY)
        ) {
          this.spokenKeys.add(`stop_hold_${stopBucket}`);
          return this.emit(
            `Imobiliza totalmente antes da linha do sinal ${country.stopText}, porque o Código de Estrada exige paragem obrigatória para ceder passagem ao cruzamento.`,
            `Parar antes da linha · Sinal ${country.stopText}`,
            'urgent',
            'STOP',
            {
              priority: SpeechPriority.EMERGENCY,
              roadContext: hud.roadContext,
              isStillValid: (live) => live.inStopZone && live.speedKmh > 1,
            },
          );
        }
      } else if (hud.activeManeuver === 'red_light') {
        this.waitingAtRedLight = true;
        const lightBucket = `red_hold_${Math.round(carZ / 35)}_${Math.floor(hud.elapsedSec / 14)}`;
        if (
          !this.spokenKeys.has(lightBucket) &&
          hud.speedKmh > 4 &&
          this.canEmitNow(SpeechPriority.EMERGENCY)
        ) {
          this.spokenKeys.add(lightBucket);
          return this.emit(
            'Trava e pára antes da linha do semáforo vermelho, porque o Código de Estrada proíbe avançar sob luz vermelha.',
            'Semáforo vermelho · Parar antes da linha',
            'urgent',
            'CROSSROAD',
            {
              priority: SpeechPriority.EMERGENCY,
              roadContext: hud.roadContext,
              isStillValid: (live) =>
                live.activeManeuver === 'red_light' &&
                live.upcomingLight !== null &&
                live.upcomingLight.state !== 'green',
            },
          );
        }
      } else if (hud.activeManeuver === 'crosswalk_yield') {
        const cwBucket = `cw_live_${Math.round(carZ / 35)}`;
        if (!this.spokenKeys.has(cwBucket) && this.canEmitNow(SpeechPriority.EMERGENCY)) {
          this.spokenKeys.add(cwBucket);
          return this.emit(
            'Pára e deixa os peões terminarem a travessia, porque o Código de Estrada dá prioridade absoluta aos peões na passadeira.',
            'Peão na passadeira · Prioridade absoluta',
            'urgent',
            'PEDESTRIAN_CROSSING',
            {
              priority: SpeechPriority.EMERGENCY,
              roadContext: hud.roadContext,
              isStillValid: (live) => live.activeManeuver === 'crosswalk_yield',
            },
          );
        }
      } else if (hud.activeManeuver === 'roundabout') {
        for (const rb of route.roundabouts) {
          if (Math.hypot(hud.carX, carZ - rb.centerZ) <= rb.outerRadius + 6) {
            const exitKey = `rb_exit_${rb.id}`;
            if (
              !this.spokenKeys.has(exitKey) &&
              carZ < rb.centerZ + 3 &&
              carZ > rb.centerZ - rb.outerRadius &&
              !hud.blinkerRight &&
              this.canEmitNow(SpeechPriority.HIGH)
            ) {
              this.spokenKeys.add(exitKey);
              return this.emit(
                'Liga o pisca direito na tecla E para sair da rotunda, porque o Código de Estrada obriga a sinalizar a saída.',
                'Ligar pisca direito (E) · Saída sinalizada',
                'guide',
                'ROUNDABOUT',
                {
                  priority: SpeechPriority.HIGH,
                  roadContext: 'roundabout',
                  isStillValid: (live) => live.activeManeuver === 'roundabout' && !live.blinkerRight,
                },
              );
            }
          }
        }
      } else if (hud.activeManeuver === 'overtaking') {
        if (
          hud.elapsedSec - this.lastOvertakeCueAt > 9.5 &&
          this.canEmitNow(SpeechPriority.HIGH)
        ) {
          this.lastOvertakeCueAt = hud.elapsedSec;
          if (!hud.blinkerLeft) {
            return this.emit(
              'Usa o pisca esquerdo ao ultrapassar e o direito ao regressar, porque o Código de Estrada obriga a sinalizar mudanças de via.',
              'Sinalizar ultrapassagem (Q / E)',
              'warning',
              'END_NO_OVERTAKE',
              {
                priority: SpeechPriority.HIGH,
                roadContext: hud.roadContext,
                isStillValid: (live) => live.activeManeuver === 'overtaking',
              },
            );
          } else {
            return this.emit(
              'Assim que ultrapassares com folga, liga o pisca direito e volta à direita, como exige o Código de Estrada.',
              'Retomar faixa direita com pisca (E)',
              'guide',
              'END_NO_OVERTAKE',
              {
                priority: SpeechPriority.NORMAL,
                roadContext: hud.roadContext,
                isStillValid: (live) => live.activeManeuver === 'overtaking',
              },
            );
          }
        }
      } else if (hud.activeManeuver === 'parking' && hud.parkingAssist) {
        const pa = hud.parkingAssist;
        const parkSignalKey = `park_sig_${pa.zoneId}`;
        const parkStopKey = `park_stop_${pa.zoneId}`;
        if (
          !pa.checks.blinkerRight &&
          !this.spokenKeys.has(parkSignalKey) &&
          this.canEmitNow(SpeechPriority.HIGH)
        ) {
          this.spokenKeys.add(parkSignalKey);
          return this.emit(
            'Liga o pisca direito na tecla E e alinha dentro das marcas da baía, como exige o Código de Estrada para estacionar.',
            'Ligar pisca direito (E) · Alinhar na baía',
            'guide',
            'PARKING_END',
            {
              priority: SpeechPriority.HIGH,
              roadContext: hud.roadContext,
              isStillValid: (live) =>
                live.activeManeuver === 'parking' && !live.parkingAssist?.checks.blinkerRight,
            },
          );
        }
        if (
          pa.phase === 'aligned_stop' &&
          hud.speedKmh > 2 &&
          !this.spokenKeys.has(parkStopKey) &&
          this.canEmitNow(SpeechPriority.HIGH)
        ) {
          this.spokenKeys.add(parkStopKey);
          return this.emit(
            'Imobiliza totalmente dentro da baía marcada, porque o Código de Estrada só considera o estacionamento regular dentro dos limites.',
            'Imobilizar totalmente na baía marcada',
            'praise',
            'PARKING_END',
            {
              priority: SpeechPriority.HIGH,
              roadContext: hud.roadContext,
              isStillValid: (live) => live.activeManeuver === 'parking' && live.speedKmh > 1,
            },
          );
        }
      }

      // Maneuver Lock: NEVER preview the next road checkpoint while executing the current maneuver!
      return this.currentMessage;
    }

    // =========================================================================
    // BELOW THIS LINE: ALL INSTRUCTIONS RESPECT FULL-SENTENCE COMPLETION!
    // If Carlos is currently speaking (or in the 450ms natural breath gap),
    // wait cleanly so he NEVER cuts off mid-sentence!
    // =========================================================================
    if (!this.canEmitNow(SpeechPriority.HIGH)) {
      return this.currentMessage;
    }

    // 4. Green-light release cue if driver was waiting at a red light
    if (
      this.waitingAtRedLight &&
      hud.upcomingLight &&
      hud.upcomingLight.state === 'green' &&
      hud.upcomingLight.distanceM <= 26 &&
      hud.speedKmh < 10
    ) {
      this.waitingAtRedLight = false;
      const greenKey = `tl_green_${Math.round(carZ / 35)}_${Math.floor(hud.elapsedSec / 12)}`;
      if (!this.spokenKeys.has(greenKey)) {
        this.spokenKeys.add(greenKey);
        return this.emit(
          'Sinal verde! Confirma o cruzamento livre e avança suavemente, porque o Código de Estrada só permite avançar com a interseção desimpedida.',
          'Semáforo verde · Avançar com cruzamento livre',
          'praise',
          'CROSSROAD',
          {
            priority: SpeechPriority.HIGH,
            roadContext: hud.roadContext,
            isStillValid: (live) => live.upcomingLight?.state === 'green' && live.speedKmh < 18,
          },
        );
      }
    }

    // 4b. Post-fine safe re-entry guidance
    if (hud.postFineGraceActive && hud.elapsedSec - this.lastPostFineCueAt > 12) {
      this.lastPostFineCueAt = hud.elapsedSec;
      return this.emit(
        'Sinaliza com o pisca e regressa à faixa direita, porque o Código de Estrada reserva a berma apenas para emergências.',
        'Sinalizar e regressar à faixa de rodagem',
        'guide',
        undefined,
        {
          priority: SpeechPriority.HIGH,
          isStillValid: (live) => live.postFineGraceActive,
        },
      );
    }

    // 4c. Reverse maneuver coaching
    if (hud.isReversing && hud.elapsedSec - this.lastReverseCueAt > 14) {
      this.lastReverseCueAt = hud.elapsedSec;
      return this.emit(
        'Em marcha-atrás, observa pelo retrovisor e manobra devagar, porque o Código de Estrada permite-a apenas como manobra auxiliar sem embaraçar o trânsito.',
        'Marcha-Atrás (R) · Manobra lenta pelo retrovisor',
        'guide',
        undefined,
        {
          priority: SpeechPriority.HIGH,
          isStillValid: (live) => live.isReversing,
        },
      );
    }

    // 4d. Proactive Mandatory Headlights Reminder
    if (
      hud.mandatoryLightsActive &&
      hud.headlightMode === 'off' &&
      hud.elapsedSec - this.lastLightsAdviceAt > 13
    ) {
      this.lastLightsAdviceAt = hud.elapsedSec;
      return this.emit(
        'Liga os médios na tecla L, porque o Código de Estrada exige luzes de cruzamento ao anoitecer e nas zonas obrigatórias sem encadear ninguém.',
        'Ligar Médios (Tecla L · Obrigação legal)',
        'warning',
        'MANDATORY_LIGHTS',
        {
          priority: SpeechPriority.HIGH,
          roadContext: hud.roadContext,
          isStillValid: (live) => live.mandatoryLightsActive && live.headlightMode === 'off',
        },
      );
    }

    // 4e. Proactive Speeding Reminder
    if (!hud.isOffRoad && hud.isSpeeding && hud.elapsedSec - this.lastSpeedingAdviceAt > 10.5) {
      this.lastSpeedingAdviceAt = hud.elapsedSec;
      return this.emit(
        `Abranda já para no máximo ${hud.activeSpeedLimit} quilómetros por hora, porque o Código de Estrada proíbe exceder o limite legal da via.`,
        `Reduzir ≤ ${hud.activeSpeedLimit} km/h · Limite legal`,
        'warning',
        speedToSignType(hud.activeSpeedLimit),
        {
          priority: SpeechPriority.HIGH,
          roadContext: hud.roadContext,
          isStillValid: (live) => !live.isOffRoad && live.isSpeeding,
        },
      );
    }

    // 5. Brief settle pause after completing a maneuver
    if (hud.elapsedSec - this.maneuverFinishedAt < 0.4) {
      return this.currentMessage;
    }

    // 5b. Guided Mode initial departure coaching if still stationary after briefing
    if (
      isGuided &&
      hud.distanceM < 4 &&
      hud.speedKmh < 2 &&
      hud.elapsedSec > 6.0 &&
      !this.spokenKeys.has('guided_start_move')
    ) {
      this.spokenKeys.add('guided_start_move');
      this.lastGuidedCoachAt = hud.elapsedSec;
      return this.emit(
        'Carrega suavemente no acelerador e mantém-te à direita, porque o Código de Estrada obriga a circular pelo lado direito da faixa de rodagem.',
        'Arrancar pela direita (Regra geral)',
        'guide',
        undefined,
        {
          priority: SpeechPriority.LOW,
          isStillValid: (live) => live.distanceM < 10 && live.speedKmh < 8,
        },
      );
    }

    // 5c. Side Avenues & Parallel Ring Boulevards: strictly live forward sign coaching
    const onMainRoute = hud.roadContext === 'main' || hud.roadContext === 'roundabout';
    if (!onMainRoute) {
      if (
        hud.roadContext !== 'offroad' &&
        hud.upcomingSign &&
        hud.upcomingSign.distanceM <= 76 &&
        hud.upcomingSign.distanceM >= 14
      ) {
        const sideKey = `${hud.roadContext}|${hud.upcomingSign.type}|${hud.upcomingSign.label}|${Math.round(hud.carZ / 55)}|${Math.round(hud.carX / 30)}`;
        if (sideKey !== this.lastSideSignKey && !this.spokenKeys.has(sideKey)) {
          this.lastSideSignKey = sideKey;
          this.spokenKeys.add(sideKey);
          const signType = hud.upcomingSign.type;
          const ctx = hud.roadContext;

          if (isGuided) {
            const exp = this.buildGuidedSignExplanation(signType, country, hud.upcomingSign.label);
            this.lastGuidedCoachAt = hud.elapsedSec;
            return this.emit(exp.text, exp.actionHint, exp.mood, signType, {
              priority: SpeechPriority.NORMAL,
              roadContext: ctx,
              isStillValid: (live) => live.roadContext === ctx && (live.upcomingSign?.distanceM ?? 0) > 6,
            });
          }

          if (signType === 'STOP') {
            return this.emit(
              `Sinal de paragem obrigatória ${country.stopText} à frente: reduz para parar antes da linha branca, porque o Código de Estrada exige ceder passagem ao cruzamento.`,
              `Paragem obrigatória · ${country.stopText}`,
              'warning',
              'STOP',
              {
                priority: SpeechPriority.HIGH,
                roadContext: ctx,
                isStillValid: (live) => live.roadContext === ctx && (live.upcomingSign?.distanceM ?? 0) > 8,
              },
            );
          }
          if (signType === 'PEDESTRIAN_CROSSING') {
            return this.emit(
              'Passadeira à frente: abranda e prepara-te para parar, porque o Código de Estrada garante prioridade absoluta aos peões.',
              'Passagem para Peões · Abrandar',
              'warning',
              'PEDESTRIAN_CROSSING',
              {
                priority: SpeechPriority.HIGH,
                roadContext: ctx,
                isStillValid: (live) => live.roadContext === ctx && (live.upcomingSign?.distanceM ?? 0) > 6,
              },
            );
          }
          if (signType.startsWith('SPEED_')) {
            return this.emit(
              `Ajusta a velocidade para no máximo ${hud.activeSpeedLimit} quilómetros por hora, conforme o limite da sinalização vertical do Código de Estrada.`,
              `Limite legal · ${hud.activeSpeedLimit} km/h`,
              'guide',
              signType,
              {
                priority: SpeechPriority.NORMAL,
                roadContext: ctx,
                isStillValid: (live) => live.roadContext === ctx,
              },
            );
          }
        }
      }
      return this.currentMessage;
    }

    // 5d. On Main Boulevard, only announce forward (-Z) checkpoints when facing forward along the route
    const facingForwardNorth = Math.cos(hud.carHeading) > 0.35;
    if (!facingForwardNorth) {
      return this.currentMessage;
    }

    // 6. SINGLE NEAREST UPCOMING CHECKPOINT OR SIGN CLUSTER (Zero overlapping lectures!)
    const lookaheadM = Math.min(134, Math.max(72, 56 + hud.speedKmh * 1.15));
    const minApproachDistM = 24;

    interface UpcomingCandidate {
      dist: number;
      targetZ: number;
      key: string;
      text: string;
      actionHint: string;
      mood: InstructorMood;
      signType: SignType;
      priority: SpeechPriority;
      coveredClusterTypes?: SignType[];
      clusterRadiusM?: number;
    }

    const candidates: UpcomingCandidate[] = [];

    for (const rb of route.roundabouts) {
      const targetZ = rb.centerZ + rb.outerRadius;
      const dist = carZ - targetZ;
      const key = `rb_entry_${rb.id}`;
      if (!this.spokenKeys.has(key) && dist < lookaheadM && dist > minApproachDistM) {
        candidates.push({
          dist,
          targetZ,
          key,
          text: `Rotunda à frente com sinal de cedência: reduz até ${sp.roundaboutMax} quilómetros por hora, cede passagem à esquerda e entra pela direita, porque no Código de Estrada quem já circula na rotunda tem prioridade.`,
          actionHint: 'Rotunda · Ceder à esquerda e entrar pela direita',
          mood: 'guide',
          signType: 'ROUNDABOUT',
          priority: SpeechPriority.HIGH,
          coveredClusterTypes: ['ROUNDABOUT_AHEAD', 'YIELD', 'ROUNDABOUT'],
          clusterRadiusM: 58,
        });
      }
    }

    for (const st of route.stops) {
      const dist = carZ - st.z;
      const key = `stop_approach_${st.id}`;
      if (!this.spokenKeys.has(key) && dist < lookaheadM && dist > minApproachDistM) {
        candidates.push({
          dist,
          targetZ: st.z,
          key,
          text: `Cruzamento com sinal ${country.stopText} e linha transversal contínua à frente: trava já para parar totalmente antes da linha, porque o Código de Estrada impõe paragem obrigatória e cedência a todos os veículos.`,
          actionHint: `Paragem obrigatória · Sinal ${country.stopText}`,
          mood: 'warning',
          signType: 'STOP',
          priority: SpeechPriority.HIGH,
          coveredClusterTypes: ['CROSSROAD', 'STOP'],
          clusterRadiusM: 46,
        });
      }
    }

    for (const tl of route.trafficLights) {
      const dist = carZ - tl.z;
      const key = `tl_approach_${tl.id}`;
      if (!this.spokenKeys.has(key) && dist < lookaheadM && dist > minApproachDistM) {
        const isMatchedLight = hud.upcomingLight && Math.abs(hud.upcomingLight.distanceM - dist) < 16;
        const lightState = isMatchedLight ? hud.upcomingLight!.state : null;
        const text =
          lightState === 'red'
            ? 'Semáforo vermelho à frente: reduz já para parar antes da linha, porque o Código de Estrada proíbe absolutamente avançar com luz vermelha.'
            : lightState === 'amber'
              ? 'Semáforo amarelo à frente: trava suavemente para parar antes da linha, porque segundo o Código de Estrada o amarelo manda parar sempre que seja seguro.'
              : lightState === 'green'
                ? 'Semáforo verde à frente: modera a velocidade e confirma a via livre, porque o Código de Estrada só permite avançar com o cruzamento desimpedido.'
                : 'Cruzamento com semáforo à frente: modera a velocidade e vigia a luz, porque segundo o Código de Estrada os semáforos prevalecem sobre as regras gerais.';
        const hint =
          lightState === 'red'
            ? 'Semáforo vermelho · Parar antes da linha'
            : lightState === 'amber'
              ? 'Semáforo amarelo · Travar para parar'
              : 'Cruzamento semaforizado · Vigiar luz';
        candidates.push({
          dist,
          targetZ: tl.z,
          key,
          text,
          actionHint: hint,
          mood: lightState === 'red' || lightState === 'amber' ? 'warning' : 'guide',
          signType: 'CROSSROAD',
          priority: SpeechPriority.HIGH,
          coveredClusterTypes: ['CROSSROAD'],
          clusterRadiusM: 42,
        });
      }
    }

    for (const cw of route.crosswalks) {
      const dist = carZ - cw.z;
      const key = `cw_approach_${cw.id}`;
      if (!this.spokenKeys.has(key) && dist < Math.min(lookaheadM, 108) && dist > minApproachDistM) {
        candidates.push({
          dist,
          targetZ: cw.z,
          key,
          text: 'Passadeira à frente: abranda, não ultrapasses e pára perante peões, porque o Código de Estrada garante prioridade absoluta aos peões nas passagens assinaladas.',
          actionHint: 'Passagem para Peões · Prioridade absoluta',
          mood: 'warning',
          signType: 'PEDESTRIAN_CROSSING',
          priority: SpeechPriority.HIGH,
          coveredClusterTypes: ['PEDESTRIAN_CROSSING'],
          clusterRadiusM: 36,
        });
      }
    }

    for (const jn of route.junctions) {
      const dist = carZ - jn.z;
      const key = `jn_approach_${jn.id}`;
      if (!this.spokenKeys.has(key) && dist < Math.min(lookaheadM, 110) && dist > minApproachDistM) {
        if (jn.kind === 't_right') {
          candidates.push({
            dist,
            targetZ: jn.z,
            key,
            text: 'Entroncamento à direita à frente: abranda e cede passagem a quem vier da direita, conforme a regra geral da prioridade à direita do Código de Estrada.',
            actionHint: 'Entroncamento à Direita · Prioridade da direita',
            mood: 'warning',
            signType: 'T_JUNCTION_RIGHT',
            priority: SpeechPriority.HIGH,
            coveredClusterTypes: ['T_JUNCTION_RIGHT'],
            clusterRadiusM: 40,
          });
        } else if (jn.kind === 'crossroad_yield') {
          candidates.push({
            dist,
            targetZ: jn.z,
            key,
            text: 'Cruzamento com sinal de cedência de passagem à frente: reduz e deixa passar quem circula na via transversal, como impõe o Código de Estrada.',
            actionHint: 'Cedência de Passagem · Reduzir e ceder',
            mood: 'warning',
            signType: 'YIELD',
            priority: SpeechPriority.HIGH,
            coveredClusterTypes: ['CROSSROAD', 'YIELD'],
            clusterRadiusM: 46,
          });
        } else {
          candidates.push({
            dist,
            targetZ: jn.z,
            key,
            text: 'Entroncamento à esquerda à frente: modera a velocidade e usa pisca se virares, porque o Código de Estrada exige precaução e proíbe ultrapassar em interseções.',
            actionHint: 'Entroncamento à Esquerda · Moderar velocidade',
            mood: 'guide',
            signType: 'T_JUNCTION_LEFT',
            priority: SpeechPriority.NORMAL,
            coveredClusterTypes: ['T_JUNCTION_LEFT'],
            clusterRadiusM: 40,
          });
        }
      }
    }

    for (const zone of route.zones) {
      const dist = carZ - zone.startZ;
      if (zone.isSchoolZone) {
        const key = `zone_school_${zone.startZ}`;
        if (!this.spokenKeys.has(key) && dist < Math.min(lookaheadM, 108) && dist > 18) {
          candidates.push({
            dist,
            targetZ: zone.startZ,
            key,
            text: `Zona escolar à frente com limite de ${sp.schoolZone} quilómetros por hora e proibição de buzinar: reduz já e mantém silêncio, porque o Código de Estrada impõe velocidade especialmente moderada junto a escolas.`,
            actionHint: `Zona Escolar · Máx. ${sp.schoolZone} km/h · Sem buzina`,
            mood: 'warning',
            signType: 'SCHOOL_ZONE',
            priority: SpeechPriority.HIGH,
            coveredClusterTypes: ['SCHOOL_ZONE', speedToSignType(sp.schoolZone), 'NO_HORN'],
            clusterRadiusM: 46,
          });
        }
      } else if (!zone.isUrban && !zone.noOvertake && zone.hasPriorityRoad) {
        const key = `zone_fl_${zone.startZ}`;
        if (!this.spokenKeys.has(key) && dist < 58 && dist > -18) {
          candidates.push({
            dist: Math.max(20, dist),
            targetZ: zone.startZ - 40,
            key,
            text: `Fora da localidade em via com prioridade: podes circular pela direita até ${sp.ruralFL} quilómetros por hora, respeitando o limite fora das localidades do Código de Estrada.`,
            actionHint: `Fora da Localidade · Via Prioritária · Máx. ${sp.ruralFL} km/h`,
            mood: 'guide',
            signType: speedToSignType(sp.ruralFL),
            priority: SpeechPriority.NORMAL,
            coveredClusterTypes: [speedToSignType(sp.ruralFL), 'PRIORITY_ROAD'],
            clusterRadiusM: 44,
          });
        }
      } else if (zone.mandatoryLightsZone) {
        const key = `zone_lights_${zone.startZ}`;
        if (!this.spokenKeys.has(key) && dist < Math.min(lookaheadM, 108) && dist > 18) {
          candidates.push({
            dist,
            targetZ: zone.startZ,
            key,
            text: `À frente começa proibição de ultrapassar com linha contínua, limite de ${sp.urbanSecondary} quilómetros por hora e médios obrigatórios na tecla L: cumpre todos estes sinais vinculativos do Código de Estrada.`,
            actionHint: `Médios (L) + Proibido Ultrapassar · Máx. ${sp.urbanSecondary} km/h`,
            mood: 'warning',
            signType: 'MANDATORY_LIGHTS',
            priority: SpeechPriority.HIGH,
            coveredClusterTypes: ['NO_OVERTAKE', speedToSignType(sp.urbanSecondary), 'MANDATORY_LIGHTS'],
            clusterRadiusM: 48,
          });
        }
      } else if (zone.isRoadworks) {
        const key = `zone_works_${zone.startZ}`;
        if (!this.spokenKeys.has(key) && dist < Math.min(lookaheadM, 110) && dist > 20) {
          candidates.push({
            dist,
            targetZ: zone.startZ,
            key,
            text: `Sinal temporário de obras na via e limite de ${sp.roadworks} quilómetros por hora à frente: abranda e contorna os cones com pisca, porque no Código de Estrada a sinalização temporária prevalece sobre as regras gerais.`,
            actionHint: `Obras na Via · Sinalização temporária ≤ ${sp.roadworks} km/h`,
            mood: 'warning',
            signType: 'ROADWORKS',
            priority: SpeechPriority.HIGH,
            coveredClusterTypes: ['ROADWORKS', speedToSignType(sp.roadworks)],
            clusterRadiusM: 42,
          });
        }
      }
    }

    for (const pz of route.parkingZones) {
      if (pz.isFinishBay) continue;
      const dist = carZ - pz.centerZ;
      const key = `parking_practice_${pz.id}`;
      if (!this.spokenKeys.has(key) && dist < 96 && dist > 22) {
        candidates.push({
          dist,
          targetZ: pz.centerZ,
          key,
          text: 'Baía de estacionamento autorizada à direita: se quiseres estacionar, abranda e liga o pisca direito, como exige o Código de Estrada.',
          actionHint: 'Baía de Estacionamento · Pisca direito (E)',
          mood: 'guide',
          signType: 'PARKING_END',
          priority: SpeechPriority.NORMAL,
          coveredClusterTypes: ['PARKING_END'],
          clusterRadiusM: 32,
        });
      }
    }

    const distToFinish = carZ - route.finishZoneZ;
    if (!this.spokenKeys.has('finish_bay') && distToFinish < 120 && distToFinish > 22) {
      candidates.push({
        dist: distToFinish,
        targetZ: route.finishZoneZ,
        key: 'finish_bay',
        text: 'Zona de estacionamento final à frente: reduz, liga o pisca direito e imobiliza dentro das marcas azuis, cumprindo a regra de estacionamento do Código de Estrada.',
        actionHint: 'Estacionamento Final · Pisca direito (E) e alinhar',
        mood: 'guide',
        signType: 'PARKING_END',
        priority: SpeechPriority.HIGH,
        coveredClusterTypes: ['PARKING_END'],
        clusterRadiusM: 35,
      });
    }

    // 6b. AULA GUIADA: Scan remaining vertical signs placed along the road (already excluding signs bundled above!)
    if (isGuided) {
      const signLookaheadM = Math.min(115, Math.max(66, 52 + hud.speedKmh * 1.0));
      for (const sign of route.signs) {
        const dist = carZ - sign.z;
        const key = `guided_sign_${sign.id}`;
        if (this.spokenKeys.has(key) || dist >= signLookaheadM || dist <= 18) continue;

        const overlapsExisting = candidates.some(
          (c) =>
            Math.abs(c.targetZ - sign.z) <= (c.clusterRadiusM ?? 28) &&
            (c.signType === sign.type || (c.coveredClusterTypes?.includes(sign.type) ?? false)),
        );
        if (overlapsExisting) {
          this.spokenKeys.add(key);
          continue;
        }

        const exp = this.buildGuidedSignExplanation(sign.type, country, sign.label);
        candidates.push({
          dist,
          targetZ: sign.z,
          key,
          text: exp.text,
          actionHint: exp.actionHint,
          mood: exp.mood,
          signType: sign.type,
          priority: SpeechPriority.NORMAL,
          coveredClusterTypes: [sign.type],
          clusterRadiusM: 28,
        });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      const nearest = candidates[0];
      if (!this.canEmitNow(nearest.priority)) {
        return this.currentMessage;
      }

      this.spokenKeys.add(nearest.key);
      if (isGuided) {
        this.lastGuidedCoachAt = hud.elapsedSec;
      }
      if (nearest.coveredClusterTypes && nearest.coveredClusterTypes.length > 0) {
        this.markCoveredClusterSigns(
          route,
          nearest.targetZ,
          nearest.coveredClusterTypes,
          nearest.clusterRadiusM ?? 42,
        );
      }

      const targetZ = nearest.targetZ;
      return this.emit(nearest.text, nearest.actionHint, nearest.mood, nearest.signType, {
        priority: nearest.priority,
        roadContext: 'main',
        liveTargetZ: targetZ,
        isStillValid: (live) =>
          (live.roadContext === 'main' || live.roadContext === 'roundabout') &&
          live.activeManeuver === 'cruising' &&
          live.carZ - targetZ > 8,
      });
    }

    // 7. Lower-priority coaching (ONLY when idle + natural breath pause satisfied!)
    if (!this.canEmitNow(SpeechPriority.LOW)) {
      return this.currentMessage;
    }

    // 7a. Guided Mode multi-lane (2+2) pavement marking briefing once moving steadily
    if (
      isGuided &&
      hud.lanesPerDirection === 2 &&
      hud.distanceM > 55 &&
      hud.speedKmh > 16 &&
      !this.spokenKeys.has('guided_multilane_tip')
    ) {
      this.spokenKeys.add('guided_multilane_tip');
      this.lastGuidedCoachAt = hud.elapsedSec;
      return this.emit(
        'Circula na via mais à direita e usa a esquerda só para ultrapassar com pisca: no Código de Estrada a linha descontínua permite mudar de via, mas a dupla contínua proíbe ir à contramão.',
        'Pavimento 2+2 · Descontínua com pisca · Dupla contínua proibida',
        'guide',
        undefined,
        { priority: SpeechPriority.LOW },
      );
    }

    // 7b. Real-time Overtaking opportunity cue
    if (
      hud.nearSlowVehicleAhead &&
      !hud.noOvertakeActive &&
      hud.speedKmh > 12 &&
      hud.elapsedSec - this.lastOvertakeCueAt > 18
    ) {
      this.lastOvertakeCueAt = hud.elapsedSec;
      return this.emit(
        'Há um veículo lento à frente e linha descontínua: se a via contrária estiver livre, liga o pisca esquerdo para ultrapassar, como exige o Código de Estrada.',
        'Ultrapassagem permitida · Pisca esquerdo (Q) se via livre',
        'guide',
        'END_NO_OVERTAKE',
        {
          priority: SpeechPriority.LOW,
          roadContext: 'main',
          isStillValid: (live) =>
            live.roadContext === 'main' &&
            live.activeManeuver === 'cruising' &&
            live.nearSlowVehicleAhead &&
            !live.noOvertakeActive,
        },
      );
    }

    // 8. AULA GUIADA CONTINUOUS REAL-TIME COACHING (Pavement lines, blinkers, fluency, Traffic Code reinforcement)
    if (isGuided) {
      const currentLineKind: 'solid' | 'dashed' | 'double_solid' =
        hud.lanesPerDirection === 2
          ? 'double_solid'
          : hud.noOvertakeActive
            ? 'solid'
            : 'dashed';

      if (
        this.lastPavementLineKind !== null &&
        currentLineKind !== this.lastPavementLineKind &&
        hud.elapsedSec - this.lastGuidedCoachAt > 6.5
      ) {
        this.lastPavementLineKind = currentLineKind;
        this.lastGuidedCoachAt = hud.elapsedSec;
        if (currentLineKind === 'solid') {
          return this.emit(
            'Linha longitudinal contínua no pavimento: mantém-te na faixa direita sem a pisar, porque o Código de Estrada proíbe transpor linhas contínuas.',
            'Pavimento · Linha Contínua (Proibido pisar)',
            'warning',
            'NO_OVERTAKE',
            {
              priority: SpeechPriority.NORMAL,
              roadContext: 'main',
              isStillValid: (live) => live.noOvertakeActive,
            },
          );
        } else if (currentLineKind === 'dashed') {
          return this.emit(
            'Linha longitudinal descontínua no pavimento: podes ultrapassar com espelho e pisca quando a via estiver livre, segundo o Código de Estrada.',
            'Pavimento · Linha Descontínua (Permitido com pisca)',
            'guide',
            'END_NO_OVERTAKE',
            {
              priority: SpeechPriority.NORMAL,
              roadContext: 'main',
              isStillValid: (live) => !live.noOvertakeActive,
            },
          );
        }
      } else if (this.lastPavementLineKind === null && hud.distanceM > 20) {
        this.lastPavementLineKind = currentLineKind;
      }

      // Coach turning off a blinker left on while cruising straight
      const leftBlinkerStuck =
        this.blinkerLeftOnSince !== null && hud.elapsedSec - this.blinkerLeftOnSince > 6.5;
      const rightBlinkerStuck =
        this.blinkerRightOnSince !== null && hud.elapsedSec - this.blinkerRightOnSince > 6.5;
      if (
        (leftBlinkerStuck || rightBlinkerStuck) &&
        !hud.nearSlowVehicleAhead &&
        hud.elapsedSec - this.lastGuidedCoachAt > 10.5
      ) {
        this.lastGuidedCoachAt = hud.elapsedSec;
        const keyLabel = leftBlinkerStuck ? 'esquerdo na tecla Q' : 'direito na tecla E';
        return this.emit(
          `Desliga o pisca ${keyLabel} após concluir a manobra, porque segundo o Código de Estrada o sinal luminoso deve cessar logo que a mudança termina.`,
          'Desligar pisca após manobra (Q / E)',
          'guide',
          undefined,
          {
            priority: SpeechPriority.LOW,
            isStillValid: (live) => live.blinkerLeft || live.blinkerRight,
          },
        );
      }

      // Coach gentle acceleration if driving abnormally slowly on a clear road
      const upcomingRedClose =
        hud.upcomingLight &&
        hud.upcomingLight.state !== 'green' &&
        hud.upcomingLight.distanceM < 75;
      if (
        hud.distanceM > 30 &&
        hud.speedKmh > 2 &&
        hud.speedKmh < Math.max(18, hud.activeSpeedLimit * 0.42) &&
        !hud.nearSlowVehicleAhead &&
        !upcomingRedClose &&
        hud.elapsedSec - this.lastGuidedCoachAt > 13.5
      ) {
        this.lastGuidedCoachAt = hud.elapsedSec;
        return this.emit(
          `Acelera suavemente até perto de ${hud.activeSpeedLimit} quilómetros por hora com a via livre, porque o Código de Estrada proíbe circular em marcha anormalmente lenta sem motivo.`,
          `Manter marcha fluida · Limite ${hud.activeSpeedLimit} km/h`,
          'guide',
          speedToSignType(hud.activeSpeedLimit),
          {
            priority: SpeechPriority.LOW,
            isStillValid: (live) =>
              live.activeManeuver === 'cruising' && live.speedKmh < live.activeSpeedLimit * 0.65,
          },
        );
      }

      // Periodic Traffic Code reinforcement so Guided Mode never goes silent on long clear stretches
      if (
        hud.distanceM > 45 &&
        hud.speedKmh > 14 &&
        hud.elapsedSec - this.lastGuidedCoachAt > 18.0
      ) {
        this.lastGuidedCoachAt = hud.elapsedSec;
        const tips: Array<{ text: string; hint: string }> = [
          {
            text: 'Circula centrado na faixa direita e consulta o retrovisor, porque o Código de Estrada obriga a transitar pela direita e vigiar o trânsito.',
            hint: 'Circulação pela direita · Vigilância pelos espelhos',
          },
          {
            text:
              hud.lanesPerDirection === 2
                ? 'Mantém-te na via da direita e usa a esquerda só para ultrapassar com pisca, conforme determina o Código de Estrada.'
                : 'Respeita a marca longitudinal central: no Código de Estrada a linha contínua proíbe ultrapassar e a descontínua exige visibilidade e pisca.',
            hint: 'Regra de vias e marcas no pavimento',
          },
          {
            text: `Mantém distância de segurança até ${hud.activeSpeedLimit} quilómetros por hora, porque o Código de Estrada exige poder parar no espaço livre à frente.`,
            hint: `Distância de segurança · Máx. ${hud.activeSpeedLimit} km/h`,
          },
        ];
        const tip = tips[this.guidedCoachCycle % tips.length];
        this.guidedCoachCycle++;
        return this.emit(tip.text, tip.hint, 'guide', undefined, {
          priority: SpeechPriority.LOW,
          roadContext: 'main',
          isStillValid: (live) => live.activeManeuver === 'cruising',
        });
      }
    }

    return this.currentMessage;
  }

  /**
   * Builds a concise, natural Guided Mode ("Aula Guiada") explanation for ANY vertical traffic sign
   * using ONLY its name (NEVER its alphanumeric code!) and explaining WHAT to do + WHY per Código de Estrada.
   */
  private buildGuidedSignExplanation(
    signType: SignType,
    country: CountryCodeConfig,
    signLabel?: string,
  ): { text: string; actionHint: string; mood: InstructorMood } {
    const info = country.signs[signType];
    const sp = country.speeds;

    switch (signType) {
      case 'STOP':
        return {
          text: `Sinal de paragem obrigatória ${country.stopText} e linha transversal contínua à frente: trava já para parar totalmente antes da linha, porque o Código de Estrada impõe paragem obrigatória e cedência de passagem.`,
          actionHint: `Paragem Obrigatória (${country.stopText}) · Parar antes da linha`,
          mood: 'warning',
        };
      case 'YIELD':
        return {
          text: 'Sinal de cedência de passagem e marca no pavimento à frente: reduz a velocidade e cede passagem, porque segundo o Código de Estrada perdes prioridade perante a via transversal.',
          actionHint: 'Cedência de Passagem · Reduzir e ceder',
          mood: 'warning',
        };
      case 'PRIORITY_ROAD':
        return {
          text: 'Sinal de estrada com prioridade à frente: mantém marcha atenta e segura, porque segundo o Código de Estrada tens prioridade nos próximos cruzamentos até ao fim desta via.',
          actionHint: 'Estrada com Prioridade · Prioridade nos cruzamentos',
          mood: 'guide',
        };
      case 'SPEED_30':
      case 'SPEED_40':
      case 'SPEED_50':
      case 'SPEED_60':
      case 'SPEED_80':
      case 'SPEED_90':
      case 'SPEED_100': {
        const limitVal = Number(signType.replace('SPEED_', '')) || sp.urbanDL;
        return {
          text: `Sinal de velocidade máxima de ${limitVal} quilómetros por hora: ajusta o acelerador para não exceder este valor, porque o Código de Estrada torna obrigatório respeitar o limite sinalizado.`,
          actionHint: `Velocidade Máxima · ${limitVal} km/h`,
          mood: limitVal <= 40 ? 'warning' : 'guide',
        };
      }
      case 'NO_OVERTAKE':
        return {
          text: 'Sinal de proibição de ultrapassar e linha contínua no pavimento: mantém-te na tua faixa sem ultrapassar nem pisar a linha, como impõe o Código de Estrada.',
          actionHint: 'Proibição de Ultrapassar + Linha Contínua',
          mood: 'warning',
        };
      case 'END_NO_OVERTAKE':
        return {
          text: 'Sinal de fim da proibição de ultrapassar e linha descontínua: podes ultrapassar com espelho e pisca se a via contrária estiver livre, segundo o Código de Estrada.',
          actionHint: 'Fim de Proibição de Ultrapassar · Linha descontínua',
          mood: 'guide',
        };
      case 'PEDESTRIAN_CROSSING':
        return {
          text: 'Sinal de passagem para peões e passadeira zebrada: abranda, não ultrapasses e pára se houver peões, porque o Código de Estrada dá-lhes prioridade absoluta.',
          actionHint: 'Passagem para Peões · Prioridade absoluta',
          mood: 'warning',
        };
      case 'SCHOOL_ZONE':
        return {
          text: `Sinal de perigo de crianças e zona escolar: reduz para no máximo ${sp.schoolZone} quilómetros por hora, porque o Código de Estrada impõe velocidade especialmente moderada junto a escolas.`,
          actionHint: `Zona Escolar · Máx. ${sp.schoolZone} km/h`,
          mood: 'warning',
        };
      case 'ROADWORKS':
        return {
          text: `Sinal temporário de obras na via: abranda para ${sp.roadworks} quilómetros por hora e contorna os cones com pisca, porque no Código de Estrada a sinalização temporária prevalece sobre as regras gerais.`,
          actionHint: `Trabalhos na Via · Máx. ${sp.roadworks} km/h`,
          mood: 'warning',
        };
      case 'ROUNDABOUT_AHEAD':
        return {
          text: `Sinal de aproximação de rotunda: reduz já para ${sp.roundaboutMax} quilómetros por hora, porque o Código de Estrada exige abrandar para ceder passagem a quem já circula na rotunda.`,
          actionHint: 'Aproximação de Rotunda · Preparar cedência',
          mood: 'warning',
        };
      case 'ROUNDABOUT':
        return {
          text: 'Sinal de sentido obrigatório em rotunda: contorna pela direita, cede passagem à esquerda e liga o pisca direito ao sair, conforme o Código de Estrada.',
          actionHint: 'Rotunda · Pela direita + Pisca (E) ao sair',
          mood: 'guide',
        };
      case 'CROSSROAD':
        return {
          text: 'Sinal de cruzamento à frente: abranda, observa a prioridade e não ultrapasses, porque o Código de Estrada proíbe ultrapassagens dentro das interseções.',
          actionHint: 'Cruzamento · Abrandar e vigiar prioridade',
          mood: 'warning',
        };
      case 'T_JUNCTION_RIGHT':
        return {
          text: 'Sinal de entroncamento à direita: abranda e cede passagem a quem vier dessa via, aplicando a regra geral da prioridade à direita do Código de Estrada.',
          actionHint: 'Entroncamento à Direita · Prioridade da direita',
          mood: 'warning',
        };
      case 'T_JUNCTION_LEFT':
        return {
          text: 'Sinal de entroncamento à esquerda: modera a velocidade e usa pisca esquerdo se virares, cumprindo o dever de precaução do Código de Estrada.',
          actionHint: 'Entroncamento à Esquerda · Precaução',
          mood: 'guide',
        };
      case 'CURVE_RIGHT':
        return {
          text: 'Atenção, curva perigosa à direita à frente: reduz a velocidade antes de entrar na curva, vira suavemente à direita e mantém-te sempre na tua faixa sem pisar a linha divisória.',
          actionHint: 'Curva à Direita · Reduzir antes de entrar',
          mood: 'warning',
        };
      case 'CURVE_LEFT':
        return {
          text: 'Curva perigosa à esquerda à frente: abranda antes do ponto de viragem, acompanha a curva pela tua direita e não cortes pela contramão.',
          actionHint: 'Curva à Esquerda · Manter faixa direita',
          mood: 'warning',
        };
      case 'CURVE_S':
        return {
          text: 'Sucessão de curvas em S à frente: modera a velocidade, faz transições suaves no volante e nunca ultrapasses em curvas de visibilidade reduzida.',
          actionHint: 'Curva e Contracurva · Direção progressiva',
          mood: 'warning',
        };
      case 'NO_HORN':
        return {
          text: 'Sinal de proibição de sinais sonoros: não uses a buzina neste troço, porque o Código de Estrada proíbe sinais sonoros aqui salvo perigo iminente.',
          actionHint: 'Proibição de Sinais Sonoros · Não buzinar',
          mood: 'warning',
        };
      case 'MANDATORY_LIGHTS':
        return {
          text: 'Sinal de luzes de cruzamento obrigatórias: circula com os médios acesos na tecla L, porque o Código de Estrada impõe esta iluminação sem encadear o sentido contrário.',
          actionHint: 'Médios Obrigatórios · Tecla L',
          mood: 'warning',
        };
      case 'NO_STOP_PARK':
        return {
          text: 'Sinal de paragem e estacionamento proibidos: mantém a marcha sem parar junto à berma, porque o Código de Estrada proíbe imobilizar o veículo neste troço.',
          actionHint: 'Paragem e Estacionamento Proibidos',
          mood: 'warning',
        };
      case 'PARKING_END':
        return {
          text: 'Sinal de parque de estacionamento e marcas no pavimento: se estacionares, liga o pisca direito e imobiliza dentro das linhas, como exige o Código de Estrada.',
          actionHint: 'Estacionamento Autorizado · Pisca direito (E)',
          mood: 'guide',
        };
      default: {
        const cleanName = signLabel || info?.title || 'sinal vertical';
        return {
          text: `Sinal de ${cleanName}: adapta já a condução, porque segundo o Código de Estrada ${info?.rule || 'a sinalização vertical é de cumprimento obrigatório.'}`,
          actionHint: cleanName,
          mood: 'guide',
        };
      }
    }
  }

  private buildPraiseText(signType: SignType | undefined, title: string): string {
    if (title === 'Colisão sem culpa do condutor') {
      return 'O outro veículo embateu no teu carro — não tens culpa nem multa, porque circulavas dentro das regras do Código de Estrada.';
    }
    switch (signType) {
      case 'STOP':
        return 'Excelente! Imobilizaste totalmente antes da linha, cumprindo a paragem obrigatória do Código de Estrada.';
      case 'PEDESTRIAN_CROSSING':
        return 'Ótima cedência! Respeitaste a prioridade absoluta dos peões na passadeira segundo o Código de Estrada.';
      case 'ROUNDABOUT':
        return 'Rotunda exemplar! Contornaste pela direita e sinalizaste a saída com pisca direito conforme o Código de Estrada.';
      case 'END_NO_OVERTAKE':
        return 'Ultrapassagem correta! Sinalizaste com os piscas e retomaste a faixa direita segundo o Código de Estrada.';
      case 'SCHOOL_ZONE':
        return 'Zona escolar cumprida na perfeição dentro da velocidade moderada exigida pelo Código de Estrada.';
      case 'MANDATORY_LIGHTS':
        return 'Muito bem! Ligaste os médios conforme a obrigação de iluminação do Código de Estrada.';
      case 'ROADWORKS':
        return 'Passaste as obras respeitando a sinalização temporária e o limite reduzido do Código de Estrada.';
      case 'PARKING_END':
        return 'Estacionamento exemplar! Sinalizaste à direita e imobilizaste dentro das marcas segundo o Código de Estrada.';
      case 'T_JUNCTION_RIGHT':
      case 'CROSSROAD':
        return 'Prioridade respeitada na perfeição de acordo com as regras de cedência do Código de Estrada!';
      default:
        return `Muito bem: ${title}, cumprindo as regras do Código de Estrada.`;
    }
  }

  private buildCorrectionText(
    signType: SignType | undefined,
    title: string,
    detail: string,
    activeLimit: number,
    country: CountryCodeConfig,
  ): string {
    if (signType && signType.startsWith('SPEED_')) {
      return `Abranda já para no máximo ${activeLimit} quilómetros por hora, porque o Código de Estrada de ${country.name} proíbe exceder este limite.`;
    }
    switch (signType) {
      case 'STOP':
        return `Desrespeitaste o sinal ${country.stopText}! Deves parar totalmente antes da linha, porque o Código de Estrada classifica isto como contraordenação muito grave.`;
      case 'PEDESTRIAN_CROSSING':
        return 'Não cedeste passagem na passadeira! Pára sempre perante peões, porque no Código de Estrada é contraordenação grave.';
      case 'ROUNDABOUT':
        return 'Corrige na rotunda! Contorna pela direita, cede passagem a quem circula e usa pisca direito ao sair segundo o Código de Estrada.';
      case 'NO_OVERTAKE':
        return 'Volta já à faixa direita! O Código de Estrada proíbe pisar a linha contínua e ultrapassar em cruzamentos ou passadeiras.';
      case 'NO_HORN':
        return 'Não uses a buzina aqui! O Código de Estrada proíbe sinais sonoros em zonas proibidas e à noite nas localidades.';
      case 'MANDATORY_LIGHTS':
        return `${detail} Cumpre esta norma obrigatória de iluminação do Código de Estrada.`;
      case 'ROADWORKS':
        return 'Abranda e contorna com folga os cones, porque segundo o Código de Estrada a sinalização temporária de obras é obrigatória.';
      case 'YIELD':
      case 'T_JUNCTION_RIGHT':
        return 'Reduz e cede passagem! O Código de Estrada obriga a dar prioridade a quem vem da direita ou já circula na via prioritária.';
      default:
        return `Atenção: ${title}. ${detail}`;
    }
  }
}
