'use client';

// Robust text-to-speech that works in Chrome, not just Safari. Chrome quirks
// handled here:
//  - getVoices() is async and returns [] until 'voiceschanged' fires
//  - utterances get garbage-collected mid-speech unless a reference is held
//  - speech is blocked until the first user gesture (autoplay policy)
//  - synthesis can get stuck "paused" — nudge it with resume()
//  - an utterance queued in the same tick as cancel() can be dropped, or leave
//    the queue wedged (speaking === true forever, nothing ever starts). So we
//    leave a short gap after any cancel, and a watchdog resets the engine and
//    retries once if speech hasn't started.
//  - a whitespace-only utterance may never report start/end on desktop Chrome,
//    jamming everything queued behind it — so the gesture warm-up that iOS
//    needs is only done on iOS.

import { announceAudio } from './audioSource';
import { unlockChime } from './chime';

const active = new Set<SpeechSynthesisUtterance>();
let unlockInstalled = false;

/** Bumped on every new speak/cancel so stale deferred work drops out. */
let gen = 0;
/** When we last called speechSynthesis.cancel() (performance.now ms). */
let lastCancelAt = -Infinity;

/** Pause after cancel() before speak() so Chrome doesn't drop the new utterance. */
const CANCEL_GAP_MS = 120;
/** If speech hasn't started by now, assume the engine is wedged and reset it. */
const START_TIMEOUT_MS = 2000;

function synth(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && window.speechSynthesis ? window.speechSynthesis : null;
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** cancel() only when something is actually queued, and note when we did. */
function hardCancel(s: SpeechSynthesis): void {
  if (s.speaking || s.pending) {
    s.cancel();
    lastCancelAt = now();
  }
}

function withVoices(fn: (voices: SpeechSynthesisVoice[]) => void): void {
  const s = synth();
  if (!s) return;
  const list = s.getVoices();
  if (list.length) {
    fn(list);
    return;
  }
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    s.removeEventListener('voiceschanged', run);
    fn(s.getVoices());
  };
  s.addEventListener('voiceschanged', run);
  setTimeout(run, 300);
}

export interface SpeakOpts {
  lang?: string;
  rate?: number;
  pitch?: number;
  onEnd?: () => void;
}

export function speakTTS(text: string, opts: SpeakOpts = {}): void {
  const s = synth();
  if (!s || !text.trim()) {
    opts.onEnd?.();
    return;
  }
  const my = ++gen;
  hardCancel(s);

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    opts.onEnd?.();
  };

  const attempt = (isRetry: boolean) => {
    if (my !== gen) return; // superseded by a newer speak/cancel
    withVoices((voices) => {
      if (my !== gen) return;
      const lang = opts.lang ?? 'en-US';
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = opts.rate ?? 0.9;
      u.pitch = opts.pitch ?? 1;
      const base = lang.slice(0, 2);
      const voice =
        voices.find((v) => v.lang === lang) ||
        voices.find((v) => v.lang.startsWith(base)) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (voice) u.voice = voice;

      let started = false;
      let settled = false;
      u.onstart = () => {
        started = true;
      };
      // Single exit for this attempt: report the end, or retry once if the
      // utterance never got going (errored early, or wedged — see watchdog).
      const settle = (spoke: boolean) => {
        if (settled) return;
        settled = true;
        active.delete(u);
        if (my !== gen) return; // superseded by a newer speak/cancel: stay quiet
        if (spoke || started || isRetry) {
          finish(); // done — or give up after the retry so sequences don't hang
          return;
        }
        hardCancel(s);
        lastCancelAt = now();
        setTimeout(() => attempt(true), CANCEL_GAP_MS);
      };
      u.onend = () => settle(true);
      u.onerror = () => settle(false);
      active.add(u); // hold a reference so Chrome doesn't GC it mid-speech
      announceAudio('tts');
      s.speak(u);
      if (s.paused) s.resume();

      // Watchdog: Chrome sometimes leaves the queue wedged so this never starts.
      setTimeout(() => {
        if (started || settled || my !== gen) return; // never cancel newer speech
        s.cancel(); // clear the wedge (fires 'canceled' on u; settle ignores it)
        lastCancelAt = now();
        settle(false);
      }, START_TIMEOUT_MS);
    });
  };

  // Never speak in the same tick as a cancel() — Chrome may drop the utterance.
  const wait = CANCEL_GAP_MS - (now() - lastCancelAt);
  if (wait > 0) setTimeout(() => attempt(false), wait);
  else attempt(false);
}

export function cancelTTS(): void {
  gen++; // drop any speak that is waiting out the cancel gap
  const s = synth();
  if (s) hardCancel(s);
}

function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac; touch support gives it away.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** Prepare audio on the first user gesture (chimes everywhere; TTS unlock on iOS). */
export function installTTSUnlock(): void {
  if (typeof window === 'undefined' || unlockInstalled) return;
  unlockInstalled = true;
  const unlock = () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    unlockChime();
    const s = synth();
    if (!s) return;
    s.getVoices();
    // iOS only allows speech once a gesture has spoken something, so prime it
    // silently. Desktop Chrome needs no warm-up (any click unlocks the page),
    // and there a whitespace utterance can jam the queue.
    if (isIOS()) {
      const warm = new SpeechSynthesisUtterance(' ');
      warm.volume = 0;
      s.speak(warm);
    }
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}
