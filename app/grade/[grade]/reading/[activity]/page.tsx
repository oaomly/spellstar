import { notFound } from 'next/navigation';
import { getActivity, allReadingActivityParams } from '@/lib/reading/exercises';
import { ReadingActivityScreen } from '@/components/reading/ReadingActivityScreen';

export function generateStaticParams() {
  return allReadingActivityParams();
}

export default async function ReadingActivityPage({
  params,
}: {
  params: Promise<{ grade: string; activity: string }>;
}) {
  const { grade, activity } = await params;
  const act = getActivity(grade, activity);
  if (!act) notFound();
  return <ReadingActivityScreen activity={act} grade={grade} />;
}
