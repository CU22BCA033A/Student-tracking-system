import Link from 'next/link';
import { Shell } from '@/components/ui';
export default function NotFound() { return <Shell><div className="mx-auto my-12 max-w-md text-center"><h1>This page was not found</h1><p className="my-4 text-soft">It may have been removed, or your account may not have access to it.</p><Link className="btn btn-main" href="/">Go to the start page</Link></div></Shell>; }
