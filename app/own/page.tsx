'use client';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { CallFlow } from '@/components/call/CallFlow';
import { forgetScene, SceneForm, sceneFromFirstPage, SituationBox } from '@/components/OwnSituation';
import { TopBar } from '@/components/TopBar';
import { sceneFromOwn, type OwnScene } from '@/lib/course';

export default function OwnSituationPage() {
  const [scene, setScene] = useState<OwnScene | null>(sceneFromFirstPage);
  const [isChanging, setChanging] = useState(false);
  useEffect(forgetScene, []);

  if (scene && !isChanging) return <CallFlow scene={sceneFromOwn(scene)} onBack={() => setScene(null)} onChange={() => setChanging(true)} />;
  return (
    <AppShell>
      {scene ? <SceneForm scene={scene} onBack={() => setChanging(false)} onDone={(changed) => { setScene(changed); setChanging(false); }} /> : (
        <div className="pg narrow">
          <TopBar title="Your situation" backTo="/talk" />
          <SituationBox label="Who do you need to talk to, and about what?" button="See who you'll meet" onScene={setScene}>
            <p className="dim">The AI turns it into a scene and plays the other person.</p>
          </SituationBox>
        </div>
      )}
    </AppShell>
  );
}
