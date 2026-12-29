// The looks a screen can have besides "ready": loading, empty and failed.
import type { ReactNode } from 'react';

type Props =
  | { kind: 'loading'; title?: string }
  | { kind: 'empty'; title: string; text: string; action?: ReactNode }
  | { kind: 'failed'; title: string; text: string; action?: ReactNode };

export function ScreenState(props: Props) {
  if (props.kind === 'loading') return <p className="dim" role="status">{props.title ?? 'Loading...'}</p>;
  return (
    <div className={props.kind === 'empty' ? 'band' : 'msg bad stack'} role={props.kind === 'failed' ? 'alert' : undefined}>
      <div><h2>{props.title}</h2><p>{props.text}</p></div>
      {props.action}
    </div>
  );
}
