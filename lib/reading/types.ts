// Data model for the Reading & Writing exercise engine (grade → semester →
// activities). An activity mirrors one lettered workbook exercise (B, C, D…):
// a single `kind` with a list of items, played like a mini-game.

export interface McqItem {
  /** Question text shown above the options. */
  prompt: string;
  /** Optional picture for the question (emoji, or img url / data URI). */
  emoji?: string;
  img?: string;
  options: string[];
  answerIndex: number;
}

export interface OrderItem {
  /** The words in their CORRECT order; shown shuffled for the child to arrange. */
  words: string[];
  /** Optional hint (e.g. the finished sentence read aloud). */
  prompt?: string;
}

export interface FillItem {
  /** Text before the blank. */
  before: string;
  /** Text after the blank. */
  after: string;
  /** The correct word for the blank. */
  answer: string;
  /** If present the child taps a choice; otherwise they type. */
  options?: string[];
  emoji?: string;
  img?: string;
}

export interface TrueFalseItem {
  statement: string;
  answer: boolean;
}

export interface MatchPair {
  /** The word/phrase in the bank. */
  label: string;
  /** The picture it matches. */
  emoji?: string;
  img?: string;
}

/** A sentence-with-a-blank whose answer is dragged from a shared bank at the top. */
export interface BankFillItem {
  before: string;
  after: string;
  answer: string;
  emoji?: string;
  img?: string;
}

/** A cloze passage: one illustration + flowing text with several blanks, all
 *  filled by dragging from one shared word bank. `text` uses "{}" tokens to
 *  mark each blank; `answers` gives the correct word for each blank in order. */
export interface ClozeActivity {
  img?: string;
  text: string;
  answers: string[];
}

interface BaseActivity {
  id: string;
  title: string;
  instruction: string;
  icon?: string;
  /** Optional reading passage / dialogue / chart shown above the items. */
  context?: string;
  /** Optional reference image (e.g. a duty chart) shown above the items. */
  contextImg?: string;
}

export type ReadingActivity =
  | (BaseActivity & { kind: 'mcq'; items: McqItem[] })
  | (BaseActivity & { kind: 'order'; items: OrderItem[] })
  | (BaseActivity & { kind: 'fill'; items: FillItem[] })
  | (BaseActivity & { kind: 'trueFalse'; items: TrueFalseItem[] })
  | (BaseActivity & { kind: 'match'; pairs: MatchPair[] })
  | (BaseActivity & { kind: 'bankfill'; items: BankFillItem[] })
  | (BaseActivity & { kind: 'cloze' } & ClozeActivity);

export type ReadingActivityKind = ReadingActivity['kind'];

export interface ReadingSemester {
  grade: number;
  semester: number;
  title: string;
  activities: ReadingActivity[];
}

/** Number of scored questions in an activity (for progress + results). */
export function activityLength(a: ReadingActivity): number {
  if (a.kind === 'match') return a.pairs.length;
  if (a.kind === 'cloze') return a.answers.length;
  return a.items.length;
}
