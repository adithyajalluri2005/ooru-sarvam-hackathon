'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCourse } from '@/lib/currentCourse';
import { languages } from '@/lib/languages';
import { Icon, type IconName } from './Icon';

const places: { href: string; icon: IconName; name: string; alsoFor?: string[] }[] = [
  { href: '/learn', icon: 'learn', name: 'Learn' },
  { href: '/talk', icon: 'talk', name: 'Talk', alsoFor: ['/own'] },
  { href: '/words', icon: 'words', name: 'My words' },
  { href: '/me', icon: 'me', name: 'Me', alsoFor: ['/wording'] },
];

export function Sidebar() {
  const path = usePathname();
  const { code, name, nativeName } = useCourse().language;
  const isBeta = languages.some((one) => one.code === code && one.isBeta);
  return (
    <nav className="side" aria-label="App">
      <Link href="/" className="logo">DesiLingo</Link>
      {places.map(({ href, icon, name, alsoFor = [] }) => (
        <Link key={href} href={href} aria-current={[href, ...alsoFor].some((start) => path.startsWith(start)) ? 'true' : undefined}>
          <Icon name={icon} />{name}
        </Link>
      ))}
      <Link className="lang" href="/me#language"><span><b className="ml" lang={code}>{nativeName}</b>{isBeta ? <small className="beta">beta</small> : null}<br />Learning {name}<br /><u>Change language</u></span></Link>
    </nav>
  );
}
