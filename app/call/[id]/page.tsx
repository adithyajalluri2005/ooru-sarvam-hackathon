import { notFound } from 'next/navigation';
import { CallGate } from '@/components/call/CallGate';
import { firstLanguage } from '@/lib/languages';
import { courseIn } from '@/lib/server/courses';

export default async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Every language has the same calls.
  if (!courseIn(firstLanguage).sceneById(id)) notFound();
  return <CallGate key={id} sceneId={id} />;
}
