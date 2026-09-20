'use client';

// Short WebAudio sound effects for correct / wrong answers. Unlike
// speechSynthesis (which is flaky on iPad — often gated by the hardware mute
// switch and slow to start in Safari), oscillator tones play reliably through
// the media channel, so every game gets dependable audio feedback.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  // AudioContext starts suspended until a user gesture; a tap answered the
  // question, so resuming here is allowed.
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Play a sequence of notes: [frequency Hz, start offset s, duration s]. */
function play(notes: [number, number, number][], type: OscillatorType, peak: number): void {
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime;
  for (const [freq, at, dur] of notes) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    // Quick fade in/out so the note doesn't click.
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(peak, now + at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + at);
    osc.stop(now + at + dur + 0.02);
  }
}

/** Cheerful two-note rising ding. */
export function chimeCorrect(): void {
  play([[660, 0, 0.14], [990, 0.11, 0.2]], 'sine', 0.18);
}

/** Gentle low "try again" buzz. */
export function chimeWrong(): void {
  play([[311, 0, 0.16], [233, 0.14, 0.24]], 'triangle', 0.16);
}

/** Warm up / resume the AudioContext on a user gesture (call from the unlock). */
export function unlockChime(): void {
  audio();
}
