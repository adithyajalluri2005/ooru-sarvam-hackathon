// Every Malayalam line in the app is shown by this component: Manglish first, then Malayalam script.
type Props = { line: { ml: string; ro: string }; size?: 'normal' | 'big' };

export function LineText({ line, size = 'normal' }: Props) {
  return (
    <span className={`two ${size === 'big' ? 't2' : 't1'}`}>
      <b lang="ml-Latn">{line.ro || line.ml}</b>
      {line.ro && line.ro !== line.ml ? <b lang="ml">{line.ml}</b> : null}
    </span>
  );
}
