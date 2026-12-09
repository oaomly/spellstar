'use client';

// Short correct / wrong sound effects for answer feedback.
//
// These play through an HTMLAudioElement (the media channel) rather than the
// Web Audio API. That matters on iOS/iPadOS: creating an AudioContext there
// silences speechSynthesis (a long-standing WebKit conflict), which would break
// every "Hear the sentence" / "Hear the word" TTS button. An <audio> element
// has no such conflict and, like the recorded word audio, ignores the ringer
// mute switch — so the chimes are reliably audible without harming TTS.

const SRC = {
  correct: '/audio/fx/correct.wav',
  wrong: '/audio/fx/wrong.wav',
} as const;

const cache: Partial<Record<keyof typeof SRC, HTMLAudioElement>> = {};

function el(kind: keyof typeof SRC): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  let a = cache[kind];
  if (!a) {
    a = new Audio(SRC[kind]);
    a.preload = 'auto';
    cache[kind] = a;
  }
  return a;
}

function play(kind: keyof typeof SRC): void {
  const a = el(kind);
  if (!a) return;
  try {
    a.currentTime = 0;
    void a.play().catch(() => {});
  } catch {
    /* ignore */
  }
}

/** Cheerful two-note rising ding. */
export function chimeCorrect(): void {
  play('correct');
}

/** Gentle low "try again" buzz. */
export function chimeWrong(): void {
  play('wrong');
}

/** Warm up the audio elements on a user gesture so the first play is instant. */
export function unlockChime(): void {
  el('correct');
  el('wrong');
}
