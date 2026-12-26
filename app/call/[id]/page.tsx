import { notFound } from 'next/navigation';
import { CallGate } from '@/components/call/CallGate';
import { sceneById } from '@/lib/course';

export default async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!sceneById(id)) notFound();
  return <CallGate key={id} sceneId={id} />;
}
