'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameResult, PhonicsChunk } from '@/lib/data/types';
import { useWordList } from '@/components/providers/WordListProvider';
import { buildQuestionSet, shuffle } from '@/lib/gameEngine/helpers';
import { splitChunks } from '@/lib/phonics/splitChunks';
import { chunkPhonemes, wordIpa } from '@/lib/phonics/chunkPhonemes';
import { GameShell } from '../shared/GameShell';
import { ResultsScreen } from '../shared/ResultsScreen';
import { Feedback } from '@/components/common/Feedback';
import { usePhonicsAudio } from '@/lib/tts/usePhonicsAudio';
import { useFeedbackSound } from '@/lib/tts/useFeedbackSound';

// Like Unscramble, but the tiles show the word's SOUNDS as phonetic symbols
// (IPA, e.g. /ʃ/ /ɑr/ /p/) instead of letters. Kids rebuild the word sound by
// sound; placing a chunk plays that sound and the goal pronunciation is shown.
// Each tile still carries its spelling chunk underneath, so ordering/checking is
// unchanged — only the label is phonetic. Words with no dictionary pronunciation
// fall back to letter labels.

interface Tile {
  id: number;
  ch: string; // the spelling chunk (used for ordering/checking)
  label: string; // what the kid sees: IPA sound, or the letters as fallback
  chunk: PhonicsChunk; // for audio
  ipa: string | null; // aligned IPA for audio
  used: boolean;
}

interface DragState {
  id: number;
  label: string;
  x: number;
  y: number;
}

function stripMiddots(s: string): string {
  return s.replace(/·/g, '');
}

export function UnscrambleSoundsGame() {
  const { words } = useWordList();
  const { playWord, playChunkSound } = usePhonicsAudio();
  const { playCorrect, playWrong } = useFeedbackSound();
  const [seed, setSeed] = useState(0);
  const questions = useMemo(() => buildQuestionSet(words), [words, seed]);
  const [q, setQ] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<GameResult[]>([]);
  const [source, setSource] = useState<Tile[]>([]);
  const [answer, setAnswer] = useState<Tile[]>([]);
  const [fb, setFb] = useState<{ show: boolean; correct: boolean }>({ show: false, correct: false });

  const dropRef = useRef<HTMLDivElement>(null);
  const dragInfo = useRef<{ id: number; startX: number; startY: number; moved: boolean } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const current = questions[q];

  // Sound chunks + their aligned IPA + the goal pronunciation.
  const sounds = useMemo(() => {
    if (!current) return { chunks: [] as PhonicsChunk[], ipas: null as (string | null)[] | null, goal: '' };
    // Drop any whitespace-only chunk (e.g. the space in a two-word phrase) so it
    // doesn't render as an empty tile.
    const chunks = splitChunks(current.word).chunks.filter((c) => c.text.trim() !== '');
    const tempWord = { ...current, chunks };
    const ipas = chunkPhonemes(tempWord);
    const goal = wordIpa(tempWord) ?? '';
    return { chunks, ipas, goal };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const target = sounds.chunks.map((c) => c.text).join('');

  useEffect(() => {
    if (!current) return;
    const built: Tile[] = sounds.chunks.map((c, i) => {
      const ipa = sounds.ipas ? sounds.ipas[i] : null;
      const label = ipa && ipa.length ? stripMiddots(ipa) : c.text;
      return { id: i, ch: c.text, label, chunk: c, ipa, used: false };
    });
    let tiles = shuffle(built);
    if (built.length > 1 && tiles.map((t) => t.ch).join('') === target) {
      tiles = shuffle(tiles);
    }
    setSource(tiles);
    setAnswer([]);
    playWord(current.word, current.audioUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  if (q >= questions.length) {
    return (
      <ResultsScreen
        score={score}
        total={questions.length}
        results={results}
        onPlayAgain={() => {
          setSeed((s) => s + 1);
          setQ(0);
          setScore(0);
          setResults([]);
        }}
      />
    );
  }

  const place = (id: number) => {
    const tile = source.find((t) => t.id === id);
    if (!tile || tile.used) return;
    setSource((s) => s.map((x) => (x.id === id ? { ...x, used: true } : x)));
    setAnswer((a) => [...a, tile]);
    playChunkSound(tile.chunk, tile.ipa);
  };

  const unplace = (tile: Tile) => {
    setSource((s) => s.map((x) => (x.id === tile.id ? { ...x, used: false } : x)));
    setAnswer((a) => a.filter((x) => x.id !== tile.id));
  };

  // Pointer drag/drop — mouse + touch (iPad). A short press that doesn't move
  // counts as a tap and also places the tile.
  const onPointerDown = (e: React.PointerEvent, tile: Tile) => {
    if (tile.used) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { id: tile.id, startX: e.clientX, startY: e.clientY, moved: false };
    setDrag({ id: tile.id, label: tile.label, x: e.clientX, y: e.clientY });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    if (!info) return;
    if (Math.abs(e.clientX - info.startX) > 6 || Math.abs(e.clientY - info.startY) > 6) info.moved = true;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const info = dragInfo.current;
    if (!info) return;
    const dz = dropRef.current?.getBoundingClientRect();
    const overZone =
      !!dz && e.clientX >= dz.left && e.clientX <= dz.right && e.clientY >= dz.top && e.clientY <= dz.bottom;
    if (overZone || !info.moved) place(info.id);
    dragInfo.current = null;
    setDrag(null);
  };

  const check = () => {
    const guess = answer.map((t) => t.ch).join('');
    const isCorrect = guess === target;
    if (isCorrect) {
      setScore((s) => s + 1);
      playCorrect();
    } else {
      playWrong();
    }
    setResults((r) => [...r, { word: current.word, correct: isCorrect }]);
    setFb({ show: true, correct: isCorrect });
    setTimeout(() => {
      setFb({ show: false, correct: isCorrect });
      setQ((n) => n + 1);
    }, 1500);
  };

  return (
    <GameShell title="Sound Unscramble" icon="🔊" score={score} progress={q / questions.length}>
      <p className="mc-prompt">Put the sounds in order to build the word</p>
      {sounds.goal && (
        <div className="sound-goal" aria-label="Pronunciation">
          /{sounds.goal}/
        </div>
      )}
      <button
        className="btn btn-secondary btn-sm"
        style={{ display: 'block', margin: '0 auto 8px' }}
        onClick={() => playWord(current.word, current.audioUrl)}
      >
        🔊 Hear it
      </button>

      <div ref={dropRef} className="answer-tiles" aria-label="Answer box">
        {answer.length === 0 && <span style={{ color: 'var(--text2)', fontSize: 14 }}>drop sounds here</span>}
        {answer.map((t) => (
          <button key={t.id} className="answer-tile sound-tile" onClick={() => unplace(t)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="scramble-letters">
        {source.map((t) => (
          <button
            key={t.id}
            className={`letter-tile sound-tile${t.used ? ' used' : ''}${drag?.id === t.id ? ' dragging' : ''}`}
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => onPointerDown(e, t)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <button className="btn btn-primary" disabled={answer.length !== sounds.chunks.length} onClick={check}>
          Check ✓
        </button>
      </div>

      {drag && (
        <div className="letter-tile sound-tile drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.label}
        </div>
      )}

      <Feedback show={fb.show} correct={fb.correct} word={current.word} />
    </GameShell>
  );
}
