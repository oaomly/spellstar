import Link from 'next/link';
import { notFound } from 'next/navigation';
import { manifest, getGradeLabel } from '@/lib/data/defaultWordLists';
import { getSemester } from '@/lib/reading/exercises';
import { WeekTile } from '@/components/home/WeekTile';

export function generateStaticParams() {
  return manifest.grades.map((g) => ({ grade: String(g.grade) }));
}

export default async function GradePage({ params }: { params: Promise<{ grade: string }> }) {
  const { grade } = await params;
  const gradeEntry = manifest.grades.find((g) => String(g.grade) === grade);
  if (!gradeEntry) notFound();

  const semester = getSemester(grade);

  return (
    <div>
      <div className="subnav">
        <Link href="/">← Home</Link>
      </div>
      <div className="section-header">
        <h2>{getGradeLabel(gradeEntry.grade)}</h2>
      </div>
      <div className="week-list">
        {gradeEntry.grade !== 'custom' && (
          <Link href={`/grade/${grade}/all`} className="week-tile">
            <div className="wt-num">🎲 All</div>
            <div className="wt-count">
              <span className="tag tag-lesson">Random words</span>
            </div>
          </Link>
        )}
        {semester && (
          <Link href={`/grade/${grade}/reading`} className="week-tile">
            <div className="wt-num">📖 Reading &amp; Writing</div>
            <div className="wt-count">
              <span className="tag tag-default">Exercises</span>
            </div>
          </Link>
        )}
        {gradeEntry.weeks.map((w) => (
          <WeekTile key={w.week} grade={grade} week={w.week} title={w.title} count={w.count} />
        ))}
      </div>
    </div>
  );
}
