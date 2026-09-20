// Bundled Reading & Writing content + lookups. Mirrors lib/data/defaultWordLists.ts:
// static JSON imports so every route pre-renders in the static export.

import type { ReadingActivity, ReadingSemester } from './types';
import g1s1 from '@/data/reading/grade1/semester1.json';

// One semester per grade for now (keyed by grade). Add more entries as needed.
const SEMESTERS: Record<string, ReadingSemester> = {
  '1': g1s1 as ReadingSemester,
};

export function getSemester(grade: number | string): ReadingSemester | null {
  return SEMESTERS[String(grade)] ?? null;
}

export function getActivity(grade: number | string, activityId: string): ReadingActivity | null {
  const sem = getSemester(grade);
  return sem?.activities.find((a) => a.id === activityId) ?? null;
}

/** Grades that have reading content (for the grade-page tile). */
export function gradesWithReading(): string[] {
  return Object.keys(SEMESTERS);
}

/** All grade × activity params for generateStaticParams. */
export function allReadingActivityParams(): { grade: string; activity: string }[] {
  const params: { grade: string; activity: string }[] = [];
  for (const [grade, sem] of Object.entries(SEMESTERS)) {
    for (const a of sem.activities) params.push({ grade, activity: a.id });
  }
  return params;
}
