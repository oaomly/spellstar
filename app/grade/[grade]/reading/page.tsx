import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSemester, gradesWithReading } from '@/lib/reading/exercises';
import { activityLength } from '@/lib/reading/types';

export function generateStaticParams() {
  return gradesWithReading().map((grade) => ({ grade }));
}

export default async function ReadingLandingPage({ params }: { params: Promise<{ grade: string }> }) {
  const { grade } = await params;
  const semester = getSemester(grade);
  if (!semester) notFound();

  return (
    <div>
      <div className="subnav">
        <Link href={`/grade/${grade}`}>← Back</Link>
      </div>
      <div className="section-header">
        <h2>📖 {semester.title}</h2>
      </div>
      <div className="exercises-grid">
        {semester.activities.map((a) => {
          const n = activityLength(a);
          return (
            <Link key={a.id} href={`/grade/${grade}/reading/${a.id}`} className="exercise-card">
              <div className="ex-icon">{a.icon ?? '📘'}</div>
              <h3>{a.title}</h3>
              <p>{a.instruction}</p>
              <span className="ex-tag">
                {n} question{n > 1 ? 's' : ''}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
