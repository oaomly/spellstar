'use client';

import { useRef, useState } from 'react';
import type { McqItem, OrderItem, FillItem, TrueFalseItem } from '@/lib/reading/types';
import { shuffle } from '@/lib/gameEngine/helpers';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Multiple choice (picture optional). Also used for alphabet-case and count. */
export function McqView({ item, onAnswer }: { item: McqItem; onAnswer: (correct: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    onAnswer(i === item.answerIndex);
  };
  return (
    <div>
      {(item.emoji || item.img) && (
        <div className="rw-qpic">
          {item.img ? <img src={item.img} alt="" /> : <span>{item.emoji}</span>}
        </div>
      )}
      <p className="mc-prompt">{item.prompt}</p>
      <div className="mc-options">
        {item.options.map((o, i) => {
          let cls = 'mc-option';
          if (picked !== null && i === item.answerIndex) cls += ' correct';
          else if (picked === i) cls += ' wrong';
          return (
            <button key={i} className={cls} disabled={picked !== null} onClick={() => choose(i)}>
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Tap-to-place word ordering: tap a word to add it, tap it in the answer to remove. */
export function OrderView({ item, onAnswer }: { item: OrderItem; onAnswer: (correct: boolean) => void }) {
  const target = item.words;
  const [source, setSource] = useState(() => {
    let s = shuffle(target.map((w, id) => ({ w, id })));
    if (target.length > 1 && s.map((t) => t.w).join(' ') === target.join(' ')) s = shuffle(s);
    return s;
  });
  const [answer, setAnswer] = useState<{ w: string; id: number }[]>([]);
  const [locked, setLocked] = useState(false);

  const used = new Set(answer.map((a) => a.id));
  const place = (id: number) => {
    if (locked || used.has(id)) return;
    const t = source.find((x) => x.id === id)!;
    setAnswer((a) => [...a, { w: t.w, id }]);
  };
  const unplace = (id: number) => {
    if (locked) return;
    setAnswer((a) => a.filter((x) => x.id !== id));
  };
  const check = () => {
    setLocked(true);
    onAnswer(answer.map((a) => a.w).join(' ') === target.join(' '));
  };

  return (
    <div>
      <p className="mc-prompt">Put the words in order:</p>
      <div className="rw-answer" aria-label="Your sentence">
        {answer.length === 0 && <span className="rw-hint">tap the words below</span>}
        {answer.map((t) => (
          <button key={t.id} className="rw-word-tile rw-answer-tile" disabled={locked} onClick={() => unplace(t.id)}>
            {t.w}
          </button>
        ))}
      </div>
      <div className="rw-words">
        {source.map((t) => (
          <button
            key={t.id}
            className={`rw-word-tile${used.has(t.id) ? ' used' : ''}`}
            disabled={locked || used.has(t.id)}
            onClick={() => place(t.id)}
          >
            {t.w}
          </button>
        ))}
      </div>
      <div style={{ textAlign: 'center', marginTop: 14 }}>
        <button className="btn btn-primary" disabled={locked || answer.length !== target.length} onClick={check}>
          Check ✓
        </button>
      </div>
    </div>
  );
}

/** Fill the blank — drag (or tap) a choice into the blank when options are given, otherwise type. */
export function FillView({ item, onAnswer }: { item: FillItem; onAnswer: (correct: boolean) => void }) {
  const [value, setValue] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ label: string; x: number; y: number } | null>(null);
  const blankRef = useRef<HTMLSpanElement>(null);
  const dragInfo = useRef<{ label: string; moved: boolean } | null>(null);
  const locked = picked !== null;

  const resolve = (choice: string) => {
    if (locked) return;
    setPicked(choice);
    onAnswer(norm(choice) === norm(item.answer));
  };

  const overBlank = (x: number, y: number) => {
    const el = blankRef.current;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left - 24 && x <= r.right + 24 && y >= r.top - 30 && y <= r.bottom + 30;
  };
  const onDown = (e: React.PointerEvent, label: string) => {
    if (locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = { label, moved: false };
    setDrag({ label, x: e.clientX, y: e.clientY });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragInfo.current) return;
    dragInfo.current.moved = true;
    setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d));
  };
  const onUp = (e: React.PointerEvent) => {
    const di = dragInfo.current;
    dragInfo.current = null;
    setDrag(null);
    if (!di) return;
    // drop on the blank, or a plain tap, both answer
    if (overBlank(e.clientX, e.clientY) || !di.moved) resolve(di.label);
  };

  return (
    <div>
      {(item.emoji || item.img) && (
        <div className="rw-qpic">
          {item.img ? <img src={item.img} alt="" /> : <span>{item.emoji}</span>}
        </div>
      )}
      <p className="mc-prompt">
        {item.before}
        <span ref={blankRef} className={`rw-blank${!locked && item.options ? ' rw-blank-drop' : ''}`}>
          {locked ? item.answer : '____'}
        </span>
        {item.after}
      </p>
      {item.options ? (
        <div className="rw-fill-bank">
          {item.options.map((o, i) => {
            let cls = 'rw-fill-chip';
            if (locked && norm(o) === norm(item.answer)) cls += ' correct';
            else if (picked === o) cls += ' wrong';
            if (drag?.label === o) cls += ' dragging';
            return (
              <button
                key={i}
                className={cls}
                disabled={locked}
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => onDown(e, o)}
                onPointerMove={onMove}
                onPointerUp={onUp}
              >
                {o}
              </button>
            );
          })}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim() && !locked) resolve(value);
          }}
          style={{ textAlign: 'center' }}
        >
          <input
            className="speed-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={locked}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="type here"
          />
          <div style={{ marginTop: 12 }}>
            <button type="submit" className="btn btn-primary" disabled={locked || !value.trim()}>
              Check ✓
            </button>
          </div>
        </form>
      )}
      {drag && (
        <div className="rw-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.label}
        </div>
      )}
    </div>
  );
}

/** True / False. */
export function TrueFalseView({ item, onAnswer }: { item: TrueFalseItem; onAnswer: (correct: boolean) => void }) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const choose = (v: boolean) => {
    if (picked !== null) return;
    setPicked(v);
    onAnswer(v === item.answer);
  };
  const btnClass = (v: boolean) => {
    if (picked === null) return 'btn btn-secondary';
    if (picked === v) return `btn ${v === item.answer ? 'btn-green' : 'btn-danger'}`;
    return 'btn btn-secondary';
  };
  return (
    <div>
      <p className="mc-prompt">{item.statement}</p>
      <div className="rw-tf">
        <button className={btnClass(true)} disabled={picked !== null} onClick={() => choose(true)}>
          👍 True
        </button>
        <button className={btnClass(false)} disabled={picked !== null} onClick={() => choose(false)}>
          👎 False
        </button>
      </div>
    </div>
  );
}
