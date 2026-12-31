import './globals.css';
import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { PRODUCT } from '@/lib/product';

export const metadata: Metadata = { title: { default: PRODUCT, template: `%s · ${PRODUCT}` }, description: 'Test analysis and exam readiness for Pre-University colleges', robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };
export default async function Root({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get('theme')?.value;
  return <html lang="en" data-theme={theme === 'dark' || theme === 'light' ? theme : undefined} suppressHydrationWarning><body>{children}</body></html>;
}
