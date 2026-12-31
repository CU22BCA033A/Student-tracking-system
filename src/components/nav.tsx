'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function Nav({ items }: { items: [string, string][] }) {
  const path = usePathname();
  return <nav aria-label="Main" className="nav no-print border-b border-line bg-surface"><div className="mx-auto flex max-w-7xl overflow-x-auto px-2">{items.map(([href, label]) => <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined}>{label}</Link>)}</div></nav>;
}
