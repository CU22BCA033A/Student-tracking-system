import { root } from '@/lib/db';
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; kind: string }> }) {
  const { slug, kind } = await params;
  const [r] = await root()`select l.full_webp, l.icon_png from college_logos l join colleges c on c.id = l.college_id where c.slug = ${slug}`;
  if (!r) return new Response('Not found', { status: 404 });
  const icon = kind === 'icon';
  return new Response(new Uint8Array(icon ? r.icon_png : r.full_webp), { headers: { 'Content-Type': icon ? 'image/png' : 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
