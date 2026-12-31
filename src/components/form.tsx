'use client';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import type { State } from '@/lib/action';

export type FormAction = (prev: State<any>, form: FormData) => Promise<State<any>>; // eslint-disable-line
/** A form that keeps what was typed when something goes wrong, and says what happened. */
export function ActionForm({ action, children, className, submit = 'Save', kind = 'main', reset, hidden, confirm: ask, small, render }: {
  action: FormAction; children?: React.ReactNode; className?: string; submit?: React.ReactNode; kind?: 'main' | 'act' | 'plain'; reset?: boolean; hidden?: Record<string, string | number | null | undefined>; confirm?: string; small?: boolean; render?: 'credentials';
}) {
  const [state, dispatch, pending] = useActionState(action, {} as State<any>); // eslint-disable-line
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && reset) ref.current?.reset(); }, [state, reset]);
  return (
    <form ref={ref} className={className ?? (children ? 'grid gap-4' : 'inline')} onSubmit={(e) => {
      e.preventDefault();
      if (ask && !window.confirm(ask)) return;
      const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => dispatch(data));
    }}>
      {Object.entries(hidden ?? {}).map(([k, v]) => v != null && <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {submit && <div className={children ? 'flex flex-wrap items-center gap-3' : 'contents'}><button className={`btn ${kind === 'main' ? 'btn-main' : kind === 'act' ? 'btn-act' : ''} ${small ? 'btn-sm' : ''}`} disabled={pending}>{pending ? 'Working…' : submit}</button></div>}
      <div aria-live="polite" className={children ? 'empty:hidden' : 'contents'}>
        {state.error && <p className="note note-bad">{state.error}</p>}
        {state.ok && <p className="note note-good">{state.ok}</p>}
      </div>
      {render === 'credentials' && state.data?.credentials?.length > 0 && <Credentials list={state.data.credentials} />}
    </form>
  );
}
type Credential = { name: string; login: string; password: string; group?: string };
function Credentials({ list }: { list: Credential[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="panel">
      <p className="mb-2"><strong>Copy or print these now.</strong> The passwords are not shown again. Each person sets their own at first sign-in.</p>
      <button type="button" className="btn btn-sm mb-2" onClick={async () => { await navigator.clipboard.writeText(['Name\tLogin\tPassword', ...list.map((c) => `${c.name}\t${c.login}\t${c.password}`)].join('\n')); setCopied(true); }}>{copied ? 'Copied' : 'Copy for Excel'}</button>
      <div className="scroll max-h-80 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>Name</th><th>Login</th><th>Temporary password</th></tr></thead><tbody>{list.map((c) => <tr key={c.login}><td>{c.name}</td><td>{c.login}</td><td><code>{c.password}</code></td></tr>)}</tbody></table></div>
    </div>
  );
}
export function ThemeToggle() {
  return <button className="link text-sm" onClick={() => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    document.cookie = `theme=${root.dataset.theme};path=/;max-age=31536000;samesite=lax`;
  }}>Light or dark</button>;
}
export const PrintButton = ({ children = 'Print or save as PDF' }: { children?: React.ReactNode }) => <button className="btn btn-main no-print" onClick={() => window.print()}>{children}</button>;
