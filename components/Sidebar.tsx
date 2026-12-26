'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './Icon';

const places: { href: string; icon: IconName; name: string; alsoFor?: string[] }[] = [
  { href: '/learn', icon: 'learn', name: 'Learn' },
  { href: '/talk', icon: 'talk', name: 'Talk', alsoFor: ['/own'] },
  { href: '/words', icon: 'words', name: 'My words' },
  { href: '/me', icon: 'me', name: 'Me', alsoFor: ['/wording'] },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <nav className="side" aria-label="App">
      <Link href="/" className="logo">DesiLingo</Link>
      {places.map(({ href, icon, name, alsoFor = [] }) => (
        <Link key={href} href={href} aria-current={[href, ...alsoFor].some((start) => path.startsWith(start)) ? 'true' : undefined}>
          <Icon name={icon} />{name}
        </Link>
      ))}
      <div className="lang"><b className="ml" lang="ml">മലയാളം</b><br />Learning Malayalam</div>
    </nav>
  );
}
