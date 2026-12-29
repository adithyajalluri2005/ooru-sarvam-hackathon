import type { ReactNode } from 'react';
import { SaveProblem } from './SaveProblem';
import { Sidebar } from './Sidebar';

/** Every screen with the sidebar. On a phone it becomes a bottom bar. */
export function AppShell({ children }: { children: ReactNode }) {
  return <div className="shell"><Sidebar /><main><SaveProblem />{children}</main></div>;
}
