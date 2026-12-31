'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) { return <div className="mx-auto my-12 max-w-md px-4 text-center"><h1>This page could not be loaded</h1><p className="my-4 text-soft">Your saved data is safe. Check your connection and try again.</p><button className="btn btn-main" onClick={reset}>Try again</button></div>; }
