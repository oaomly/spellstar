import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// A scripted stand-in for window.speechSynthesis. `wedgeFirst` utterances behave
// like the stuck Chrome queue we observed (speaking === true, never starts);
// after that it behaves normally (start, then end 300ms later).

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  voice: unknown = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function makeEngine(wedgeFirst: number) {
  const log: string[] = [];
  let live: FakeUtterance[] = [];
  let wedgesLeft = wedgeFirst;
  const t = () => Date.now();
  const eng = {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [{ lang: 'en-US', name: 'Samantha' }],
    addEventListener() {},
    removeEventListener() {},
    resume() {},
    cancel() {
      log.push(`${t()} cancel`);
      const killed = live;
      live = [];
      eng.speaking = false;
      killed.forEach((u) => u.onerror?.({ error: 'canceled' }));
    },
    speak(u: FakeUtterance) {
      log.push(`${t()} speak "${u.text}"`);
      live.push(u);
      eng.speaking = true;
      if (wedgesLeft > 0) {
        wedgesLeft--;
        return; // wedged: never starts, never ends
      }
      setTimeout(() => {
        if (!live.includes(u)) return;
        log.push(`${t()} start "${u.text}"`);
        u.onstart?.();
        setTimeout(() => {
          if (!live.includes(u)) return;
          live = live.filter((x) => x !== u);
          eng.speaking = live.length > 0;
          log.push(`${t()} end "${u.text}"`);
          u.onend?.();
        }, 300);
      }, 50);
    },
  };
  return { eng, log };
}

const listeners: Record<string, Array<() => void>> = {};

function install(engine: ReturnType<typeof makeEngine>['eng'], userAgent: string, maxTouchPoints = 0) {
  for (const k of Object.keys(listeners)) delete listeners[k];
  vi.stubGlobal('window', {
    speechSynthesis: engine,
    dispatchEvent() {},
    addEventListener(type: string, fn: () => void) {
      (listeners[type] ??= []).push(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn);
    },
  });
  vi.stubGlobal('navigator', { userAgent, maxTouchPoints });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal(
    'Audio',
    class {
      preload = '';
      currentTime = 0;
      play() {
        return Promise.resolve();
      }
    },
  );
}

const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

async function loadSpeak() {
  vi.resetModules();
  return import('./speak');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('speakTTS', () => {
  it('speaks normally and reports the end once', async () => {
    const { eng, log } = makeEngine(0);
    install(eng, MAC_CHROME);
    const { speakTTS } = await loadSpeak();
    const onEnd = vi.fn();
    speakTTS('hello', { onEnd });
    await vi.advanceTimersByTimeAsync(1000);
    expect(log.filter((l) => l.includes('start'))).toHaveLength(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('never calls speak() in the same tick as cancel()', async () => {
    const { eng, log } = makeEngine(0);
    install(eng, MAC_CHROME);
    const { speakTTS } = await loadSpeak();
    speakTTS('first');
    await vi.advanceTimersByTimeAsync(100); // "first" is now speaking
    speakTTS('second');
    await vi.advanceTimersByTimeAsync(1000);
    const secondIdx = log.findIndex((l) => l.includes('speak "second"'));
    // The cancel that cleared "first" — the last one logged before "second" was spoken.
    const cancelLine = log.slice(0, secondIdx).filter((l) => l.endsWith('cancel')).pop()!;
    const cancelAt = Number(cancelLine.split(' ')[0]);
    const secondAt = Number(log[secondIdx].split(' ')[0]);
    expect(secondAt - cancelAt).toBeGreaterThanOrEqual(100);
    expect(log.some((l) => l.includes('start "second"'))).toBe(true);
  });

  it('recovers from a wedged queue by resetting and retrying once', async () => {
    const { eng, log } = makeEngine(1); // first utterance wedges, like Chrome did
    install(eng, MAC_CHROME);
    const { speakTTS } = await loadSpeak();
    const onEnd = vi.fn();
    speakTTS('weighing scale', { onEnd });
    await vi.advanceTimersByTimeAsync(5000);
    expect(log.filter((l) => l.includes('speak "weighing scale"'))).toHaveLength(2);
    expect(log.some((l) => l.includes('start "weighing scale"'))).toBe(true);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('gives up after one retry so a waiting sequence still continues', async () => {
    const { eng, log } = makeEngine(99); // permanently wedged
    install(eng, MAC_CHROME);
    const { speakTTS } = await loadSpeak();
    const onEnd = vi.fn();
    speakTTS('sss', { onEnd });
    await vi.advanceTimersByTimeAsync(10000);
    expect(log.filter((l) => l.includes('speak "sss"'))).toHaveLength(2);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('a superseded utterance stays quiet and its watchdog never cancels newer speech', async () => {
    const { eng, log } = makeEngine(1);
    install(eng, MAC_CHROME);
    const { speakTTS } = await loadSpeak();
    const oldEnd = vi.fn();
    const newEnd = vi.fn();
    speakTTS('old', { onEnd: oldEnd });
    await vi.advanceTimersByTimeAsync(500);
    speakTTS('new', { onEnd: newEnd });
    await vi.advanceTimersByTimeAsync(5000);
    expect(oldEnd).not.toHaveBeenCalled();
    expect(newEnd).toHaveBeenCalledTimes(1);
    expect(log.some((l) => l.includes('end "new"'))).toBe(true);
  });

  it('cancelTTS drops a speak that is still waiting out the cancel gap', async () => {
    const { eng, log } = makeEngine(0);
    install(eng, MAC_CHROME);
    const { speakTTS, cancelTTS } = await loadSpeak();
    speakTTS('first');
    await vi.advanceTimersByTimeAsync(100);
    speakTTS('second'); // deferred behind the gap
    cancelTTS();
    await vi.advanceTimersByTimeAsync(1000);
    expect(log.some((l) => l.includes('speak "second"'))).toBe(false);
  });
});

describe('installTTSUnlock', () => {
  it('does not queue a whitespace warm-up on desktop Chrome', async () => {
    const { eng, log } = makeEngine(0);
    install(eng, MAC_CHROME, 0);
    const { installTTSUnlock } = await loadSpeak();
    installTTSUnlock();
    listeners.pointerdown?.forEach((f) => f());
    expect(log.some((l) => l.includes('speak'))).toBe(false);
  });

  it('still primes speech silently on iPad', async () => {
    const { eng, log } = makeEngine(0);
    install(eng, IPAD, 5);
    const { installTTSUnlock } = await loadSpeak();
    installTTSUnlock();
    listeners.pointerdown?.forEach((f) => f());
    expect(log.some((l) => l.includes('speak " "'))).toBe(true);
  });
});
