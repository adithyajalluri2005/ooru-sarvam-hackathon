import { notFound } from 'next/navigation';
import { LessonScreen } from '@/components/lesson/LessonScreen';
import { isModuleId, lessonsPerModule } from '@/lib/course';

type Props = { params: Promise<{ module: string; part: string }> };

export default async function LessonPage({ params }: Props) {
  const { module: moduleText, part: partText } = await params;
  const [moduleId, partNumber] = [Number(moduleText), Number(partText)];
  if (!isModuleId(moduleId) || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > lessonsPerModule) notFound();
  return <LessonScreen key={`${moduleId}-${partNumber}`} moduleId={moduleId} part={partNumber - 1} />;
}
