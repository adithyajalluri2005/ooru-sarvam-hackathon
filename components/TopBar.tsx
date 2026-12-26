import Link from 'next/link';
import { Icon } from './Icon';

type Props = { title: string } & ({ backTo: string; onBack?: never } | { backTo?: never; onBack: () => void });

export function TopBar({ title, backTo, onBack }: Props) {
  return (
    <header className="top">
      {backTo ? <Link className="ic" href={backTo} aria-label="Back"><Icon name="back" /></Link> : <button className="ic" onClick={onBack} aria-label="Back"><Icon name="back" /></button>}
      <h1>{title}</h1>
    </header>
  );
}
