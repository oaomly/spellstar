'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameResult } from '@/lib/data/types';
import type { ReadingActivity, MatchPair, BankFillItem } from '@/lib/reading/types';
import { activityLength } from '@/lib/reading/types';
import { shuffle } from '@/lib/gameEngine/helpers';
import { useSettings } from '@/components/providers/SettingsProvider';
import { useFeedbackSound } from '@/lib/tts/useFeedbackSound';
import { Feedback } from '@/components/common/Feedback';
import { Confetti } from '@/components/common/Confetti';
import { McqView, OrderView, FillView, TrueFalseView } from './items';

export function ReadingActivityScreen({ activity, grade }: { activity: ReadingActivity; grade: string }) {
  const backHref = `/grade/${grade}/reading`;
  const total = activityLength(activity);

  // All hooks run unconditionally (before any early return).
  const [seed, setSeed] = useState(0);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<GameResult[]>([]);
  const [fb, setFb] = useState<{ show: boolean; correct: boolean }>({ show: false, correct: false });
  const [locked, setLocked] = useState(false);
  const [done, setDone] = useState(false);

  const { playCorrect, playWrong } = useFeedbackSound();
  const soundRef = useRef({ playCorrect, playWrong });
  soundRef.current = { playCorrect, playWrong };

  const restart = () => {
    setSeed((s) => s + 1);
    setIdx(0);
    setScore(0);
    setResults([]);
    setFb({ show: false, correct: false });
    setLocked(false);
    setDone(false);
  };

  const answer = (correct: boolean, label: string) => {
    if (locked) return;
    setLocked(true);
    if (correct) setScore((s) => s + 1);
    setResults((r) => [...r, { word: label, correct }]);
    setFb({ show: true, correct });
    if (correct) soundRef.current.playCorrect();
    else soundRef.current.playWrong();
    setTimeout(() => {
      setFb({ show: false, correct });
      setLocked(false);
      if (activity.kind !== 'match' && activity.kind !== 'cloze' && idx + 1 >= activity.items.length) setDone(true);
      else setIdx((n) => n + 1);
    }, 1200);
  };

  if (done) {
    return <ReadingResults score={score} total={total} results={results} backHref={backHref} onPlayAgain={restart} />;
  }

  if (activity.kind === 'match') {
    return (
      <MatchBoard
        key={seed}
        pairs={activity.pairs}
        title={activity.title}
        instruction={activity.instruction}
        backHref={backHref}
        onDone={(s, r) => {
          setScore(s);
          setResults(r);
          setDone(true);
        }}
      />
    );
  }

  if (activity.kind === 'bankfill') {
    return (
      <BankFillBoard
        key={seed}
        items={activity.items}
        title={activity.title}
        instruction={activity.instruction}
        backHref={backHref}
        onDone={(s, r) => {
          setScore(s);
          setResults(r);
          setDone(true);
        }}
      />
    );
  }

  if (activity.kind === 'cloze') {
    return (
      <ClozeBoard
        key={seed}
        img={activity.img}
        text={activity.text}
        answers={activity.answers}
        title={activity.title}
        instruction={activity.instruction}
        backHref={backHref}
        onDone={(s, r) => {
          setScore(s);
          setResults(r);
          setDone(true);
        }}
      />
    );
  }

  return (
    <ReadingShell
      title={activity.title}
      instruction={activity.instruction}
      score={score}
      progress={idx / total}
      backHref={backHref}
    >
      {activity.contextImg && (
        <div className="rw-context-img">
          <img src={activity.contextImg} alt="" />
        </div>
      )}
      {activity.context && <div className="rw-context">{activity.context}</div>}
      <div key={idx}>
        {activity.kind === 'mcq' && (
          <McqView item={activity.items[idx]} onAnswer={(c) => answer(c, activity.items[idx].prompt.slice(0, 40))} />
        )}
        {activity.kind === 'order' && (
          <OrderView item={activity.items[idx]} onAnswer={(c) => answer(c, activity.items[idx].words.join(' '))} />
        )}
        {activity.kind === 'fill' && (
          <FillView item={activity.items[idx]} onAnswer={(c) => answer(c, activity.items[idx].answer)} />
        )}
        {activity.kind === 'trueFalse' && (
          <TrueFalseView item={activity.items[idx]} onAnswer={(c) => answer(c, activity.items[idx].statement.slice(0, 40))} />
        )}
      </div>
      <Feedback show={fb.show} correct={fb.correct} />
    </ReadingShell>
  );
}

function ReadingShell({
  title,
  instruction,
  score,
  progress,
  backHref,
  children,
}: {
  title: string;
  instruction: string;
  score: number;
  progress: number;
  backHref: string;
  children: React.ReactNode;
}) {
  return (
    <div className="game-area">
      <div className="game-header">
        <Link href={backHref} className="btn btn-secondary btn-sm">
          ← Back
        </Link>
        <h2>{title}</h2>
        <div className="score-badge">⭐ {score}</div>
      </div>
      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="mc-prompt" style={{ color: 'var(--text2)', fontSize: 14 }}>
        {instruction}
      </p>
      {children}
    </div>
  );
}

function MatchBoard({
  pairs,
  title,
  instruction,
  backHref,
  onDone,
}: {
  pairs: MatchPair[];
  title: string;
  instruction: string;
  backHref: string;
  onDone: (score: number, results: GameResult[]) => void;
}) {
  const { playCorrect, playWrong } = useFeedbackSound();
  const labels = useMemo(() => shuffle(pairs.map((p, i) => ({ ...p, i }))), [pairs]);
  const pics = useMemo(() => shuffle(pairs.map((p, i) => ({ ...p, i }))), [pairs]);
  const [selected, setSelected] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [wrong, setWrong] = useState<number | null>(null);

  const [drag, setDrag] = useState<{ i: number; label: string; x: number; y: number } | null>(null);
  const picRefs = useRef<Map<number, HTMLElement>>(new Map());
  const dragInfo = useRef<{ i: number; sx: number; sy: number; moved: boolean } | null>(null);

  const resolve = (i: number, j: number) => {
    if (matched.has(i) || matched.has(j)) return;
    if (i === j) {
      const next = new Set(matched).add(i);
      setMatched(next);
      setSelected(null);
      playCorrect();
      if (next.size === pairs.length) {
        const results: GameResult[] = pairs.map((p, idx) => ({ word: p.label, correct: !missed.has(idx) }));
        setTimeout(() => onDone(pairs.length - missed.size, results), 300);
      }
    } else {
      setMissed((m) => new Set(m).add(i));
      setWrong(j);
      setSelected(null);
      playWrong();
      setTimeout(() => setWrong(null), 450);
    }
  };

  const hitPic = (x: number, y: number): number | null => {
    for (const [idx, el] of picRefs.current) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return idx;
    }
    return null;
  };

  // Drag a bank answer onto a picture; a short press that doesn't move is a tap-select.
  const onDown = (e: React.PointerEvent, i: number) => {
    if (matched.has(i)) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { i, sx: e.clientX, sy: e.clientY, moved: false };
    setSelected(i);
    setDrag({ i, label: pairs[i].label, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    if (!di) return;
    if (Math.abs(e.clientX - di.sx) > 6 || Math.abs(e.clientY - di.sy) > 6) di.moved = true;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const onUp = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    dragInfo.current = null;
    setDrag(null);
    if (!di) return;
    const j = hitPic(e.clientX, e.clientY);
    if (j !== null) resolve(di.i, j);
  };

  return (
    <div className="game-area">
      <div className="game-header">
        <Link href={backHref} className="btn btn-secondary btn-sm">
          ← Back
        </Link>
        <h2>{title}</h2>
        <div className="score-badge">
          {matched.size}/{pairs.length}
        </div>
      </div>
      <p className="mc-prompt" style={{ color: 'var(--text2)', fontSize: 14 }}>
        {instruction}
      </p>
      <div className="rw-match">
        <div className="rw-bank">
          {labels.map((p) => (
            <button
              key={p.i}
              className={`rw-bank-item${selected === p.i ? ' selected' : ''}${matched.has(p.i) ? ' done' : ''}${drag?.i === p.i ? ' dragging' : ''}`}
              disabled={matched.has(p.i)}
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => onDown(e, p.i)}
              onPointerMove={onMove}
              onPointerUp={onUp}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="rw-pics">
          {pics.map((p) => (
            <button
              key={p.i}
              ref={(el) => {
                if (el) picRefs.current.set(p.i, el);
                else picRefs.current.delete(p.i);
              }}
              className={`rw-pic-card${matched.has(p.i) ? ' done' : ''}${wrong === p.i ? ' wrong' : ''}`}
              disabled={matched.has(p.i)}
              onClick={() => {
                if (selected !== null) resolve(selected, p.i);
              }}
            >
              {p.img ? <img src={p.img} alt="" /> : <span>{p.emoji}</span>}
            </button>
          ))}
        </div>
      </div>
      {drag && (
        <div className="rw-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.label}
        </div>
      )}
    </div>
  );
}

function BankFillBoard({
  items,
  title,
  instruction,
  backHref,
  onDone,
}: {
  items: BankFillItem[];
  title: string;
  instruction: string;
  backHref: string;
  onDone: (score: number, results: GameResult[]) => void;
}) {
  const { playCorrect, playWrong } = useFeedbackSound();
  const norm = (s: string) => s.trim().toLowerCase();
  const bank = useMemo(() => shuffle(items.map((it, i) => ({ answer: it.answer, i }))), [items]);
  const [filled, setFilled] = useState<Map<number, string>>(new Map());
  const [placed, setPlaced] = useState<Set<string>>(new Set());
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ answer: string; x: number; y: number } | null>(null);
  const blankRefs = useRef<Map<number, HTMLElement>>(new Map());
  const dragInfo = useRef<{ answer: string; sx: number; sy: number; moved: boolean } | null>(null);

  const resolve = (answer: string, row: number) => {
    if (filled.has(row)) return;
    if (norm(items[row].answer) === norm(answer)) {
      const nf = new Map(filled).set(row, items[row].answer);
      setFilled(nf);
      setPlaced((p) => new Set(p).add(norm(answer)));
      setSelected(null);
      playCorrect();
      if (nf.size === items.length) {
        const results: GameResult[] = items.map((it, i) => ({ word: it.answer, correct: !missed.has(i) }));
        setTimeout(() => onDone(items.length - missed.size, results), 300);
      }
    } else {
      setMissed((m) => new Set(m).add(row));
      setWrong(row);
      setSelected(null);
      playWrong();
      setTimeout(() => setWrong(null), 450);
    }
  };

  const hitRow = (x: number, y: number): number | null => {
    for (const [idx, el] of blankRefs.current) {
      const r = el.getBoundingClientRect();
      if (x >= r.left - 30 && x <= r.right + 30 && y >= r.top - 16 && y <= r.bottom + 16) return idx;
    }
    return null;
  };
  const onDown = (e: React.PointerEvent, answer: string) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { answer, sx: e.clientX, sy: e.clientY, moved: false };
    setSelected(answer);
    setDrag({ answer, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    if (!di) return;
    if (Math.abs(e.clientX - di.sx) > 6 || Math.abs(e.clientY - di.sy) > 6) di.moved = true;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const onUp = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    dragInfo.current = null;
    setDrag(null);
    if (!di) return;
    const j = hitRow(e.clientX, e.clientY);
    if (j !== null) resolve(di.answer, j);
  };

  const remaining = bank.filter((b) => !placed.has(norm(b.answer)));

  return (
    <div className="game-area">
      <div className="game-header">
        <Link href={backHref} className="btn btn-secondary btn-sm">
          ← Back
        </Link>
        <h2>{title}</h2>
        <div className="score-badge">
          {filled.size}/{items.length}
        </div>
      </div>
      <p className="mc-prompt" style={{ color: 'var(--text2)', fontSize: 14 }}>
        {instruction}
      </p>
      <div className="rw-bankbar">
        {remaining.map((b) => (
          <button
            key={b.i}
            className={`rw-fill-chip${selected === b.answer ? ' selected' : ''}${drag?.answer === b.answer ? ' dragging' : ''}`}
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => onDown(e, b.answer)}
            onPointerMove={onMove}
            onPointerUp={onUp}
          >
            {b.answer}
          </button>
        ))}
      </div>
      <div className="rw-rows">
        {items.map((it, j) => (
          <div
            key={j}
            className={`rw-row${wrong === j ? ' wrong' : ''}${filled.has(j) ? ' done' : ''}`}
            onClick={() => {
              if (selected !== null) resolve(selected, j);
            }}
          >
            {(it.emoji || it.img) && (
              <div className="rw-row-pic">{it.img ? <img src={it.img} alt="" /> : <span>{it.emoji}</span>}</div>
            )}
            <p className="rw-row-text">
              {it.before}
              <span
                ref={(el) => {
                  if (el) blankRefs.current.set(j, el);
                  else blankRefs.current.delete(j);
                }}
                className={`rw-blank${!filled.has(j) ? ' rw-blank-drop' : ''}`}
              >
                {filled.get(j) ?? '____'}
              </span>
              {it.after}
            </p>
          </div>
        ))}
      </div>
      {drag && (
        <div className="rw-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.answer}
        </div>
      )}
    </div>
  );
}

function ClozeBoard({
  img,
  text,
  answers,
  title,
  instruction,
  backHref,
  onDone,
}: {
  img?: string;
  text: string;
  answers: string[];
  title: string;
  instruction: string;
  backHref: string;
  onDone: (score: number, results: GameResult[]) => void;
}) {
  const { playCorrect, playWrong } = useFeedbackSound();
  const norm = (s: string) => s.trim().toLowerCase();
  // Split the passage into text segments; a blank sits between each pair.
  const segments = useMemo(() => text.split('{}'), [text]);
  // Shared bank: one chip per blank (answers may repeat, so key by index).
  const bank = useMemo(() => shuffle(answers.map((answer, i) => ({ answer, i }))), [answers]);

  const [filled, setFilled] = useState<Map<number, string>>(new Map());
  const [usedChips, setUsedChips] = useState<Set<number>>(new Set());
  const [missed, setMissed] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<{ answer: string; chip: number } | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ answer: string; x: number; y: number } | null>(null);
  const blankRefs = useRef<Map<number, HTMLElement>>(new Map());
  const dragInfo = useRef<{ answer: string; chip: number; sx: number; sy: number; moved: boolean } | null>(null);

  const resolve = (answer: string, chip: number, blank: number) => {
    if (filled.has(blank)) return;
    if (norm(answers[blank]) === norm(answer)) {
      const nf = new Map(filled).set(blank, answers[blank]);
      setFilled(nf);
      setUsedChips((u) => new Set(u).add(chip));
      setSelected(null);
      playCorrect();
      if (nf.size === answers.length) {
        const results: GameResult[] = answers.map((a, i) => ({ word: a, correct: !missed.has(i) }));
        setTimeout(() => onDone(answers.length - missed.size, results), 300);
      }
    } else {
      setMissed((m) => new Set(m).add(blank));
      setWrong(blank);
      setSelected(null);
      playWrong();
      setTimeout(() => setWrong(null), 450);
    }
  };

  const hitBlank = (x: number, y: number): number | null => {
    for (const [idx, el] of blankRefs.current) {
      const r = el.getBoundingClientRect();
      if (x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 20 && y <= r.bottom + 20) return idx;
    }
    return null;
  };
  const onDown = (e: React.PointerEvent, answer: string, chip: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { answer, chip, sx: e.clientX, sy: e.clientY, moved: false };
    setSelected({ answer, chip });
    setDrag({ answer, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    if (!di) return;
    if (Math.abs(e.clientX - di.sx) > 6 || Math.abs(e.clientY - di.sy) > 6) di.moved = true;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const onUp = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    dragInfo.current = null;
    setDrag(null);
    if (!di) return;
    const j = hitBlank(e.clientX, e.clientY);
    if (j !== null) resolve(di.answer, di.chip, j);
  };

  return (
    <div className="game-area">
      <div className="game-header">
        <Link href={backHref} className="btn btn-secondary btn-sm">
          ← Back
        </Link>
        <h2>{title}</h2>
        <div className="score-badge">
          {filled.size}/{answers.length}
        </div>
      </div>
      <p className="mc-prompt" style={{ color: 'var(--text2)', fontSize: 14 }}>
        {instruction}
      </p>
      <div className="rw-bankbar">
        {bank.map((b) =>
          usedChips.has(b.i) ? null : (
            <button
              key={b.i}
              className={`rw-fill-chip${selected?.chip === b.i ? ' selected' : ''}${
                drag?.answer === b.answer && dragInfo.current?.chip === b.i ? ' dragging' : ''
              }`}
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => onDown(e, b.answer, b.i)}
              onPointerMove={onMove}
              onPointerUp={onUp}
            >
              {b.answer}
            </button>
          ),
        )}
      </div>
      {img && (
        <div className="rw-qpic">
          <img src={img} alt="" />
        </div>
      )}
      <p className="rw-passage">
        {segments.map((seg, i) => (
          <span key={i}>
            {seg}
            {i < answers.length && (
              <span
                ref={(el) => {
                  if (el) blankRefs.current.set(i, el);
                  else blankRefs.current.delete(i);
                }}
                className={`rw-blank${wrong === i ? ' rw-blank-wrong' : ''}${
                  !filled.has(i) ? ' rw-blank-drop' : ' rw-blank-done'
                }`}
                onClick={() => {
                  if (selected) resolve(selected.answer, selected.chip, i);
                }}
              >
                {filled.get(i) ?? `(${i + 1}) ____`}
              </span>
            )}
          </span>
        ))}
      </p>
      {drag && (
        <div className="rw-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.answer}
        </div>
      )}
    </div>
  );
}

function ReadingResults({
  score,
  total,
  results,
  backHref,
  onPlayAgain,
}: {
  score: number;
  total: number;
  results: GameResult[];
  backHref: string;
  onPlayAgain: () => void;
}) {
  const { settings } = useSettings();
  const [burst, setBurst] = useState(0);
  const pct = total > 0 ? score / total : 0;
  const stars = pct >= 0.8 ? '⭐⭐⭐' : pct >= 0.5 ? '⭐⭐' : '⭐';
  useEffect(() => {
    if (settings.confetti && pct >= 0.5) setBurst(Date.now());
  }, [settings.confetti, pct]);
  return (
    <div className="result-card">
      {settings.confetti && pct >= 0.5 && <Confetti trigger={burst} />}
      <div className="result-stars">{stars}</div>
      <div className="result-score">
        {score}/{total}
      </div>
      <div className="result-label">
        {pct >= 0.8 ? 'Fantastic work! 🎉' : pct >= 0.5 ? 'Nice job! Keep going 💪' : 'Good try — keep practising!'}
      </div>
      {results.length > 0 && (
        <div className="result-items">
          {results.map((r, i) => (
            <div key={i} className="result-item">
              <span className="ri-word">{r.word}</span>
              <span className="ri-status">{r.correct ? '✅' : '❌'}</span>
            </div>
          ))}
        </div>
      )}
      <div className="result-actions">
        <button className="btn btn-primary" onClick={onPlayAgain}>
          Play Again 🔄
        </button>
        <Link href={backHref} className="btn btn-secondary">
          Back
        </Link>
      </div>
    </div>
  );
}
