import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';

export type State<D = unknown> = { ok?: string; error?: string; data?: D; at?: number };
export class Problem extends Error {}
/** Turns errors into messages people can act on. Unexpected ones are logged, not shown. */
export function act<D = unknown>(fn: (form: FormData) => Promise<State<D> | void>) {
  return async (_prev: State<D>, form: FormData): Promise<State<D>> => {
    try {
      return { ...(await fn(form)), at: Date.now() };
    } catch (e) {
      unstable_rethrow(e);
      return { error: message(e), at: Date.now() };
    }
  };
}
export function message(e: unknown): string {
  if (e instanceof Problem) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? 'Please check the form.';
  const code = (e as { code?: string })?.code;
  if (code === '23505') return 'That already exists. Please use a different name or number.';
  if (code === '42501') return 'You do not have permission to do this.';
  if (code === '23503') return 'This is still used somewhere else, so it cannot be changed or removed.';
  console.error(e);
  return 'Something went wrong and nothing was saved. Please try again.';
}
