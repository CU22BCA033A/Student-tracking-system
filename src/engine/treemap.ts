export type Rect<T> = { item: T; x: number; y: number; w: number; h: number };
/** Squarified treemap: areas match values, tiles stay close to square. */
export function treemap<T>(items: { item: T; value: number }[], w: number, h: number): Rect<T>[] {
  const total = items.reduce((a, i) => a + i.value, 0);
  if (!total) return [];
  const list = [...items].sort((a, b) => b.value - a.value).map((i) => ({ item: i.item, area: (i.value / total) * w * h }));
  const out: Rect<T>[] = [];
  let x = 0, y = 0, cw = w, ch = h;
  const worst = (row: typeof list, side: number) => { const s = row.reduce((a, r) => a + r.area, 0); return Math.max(...row.map((r) => Math.max((side * side * r.area) / (s * s), (s * s) / (side * side * r.area)))); };
  while (list.length) {
    const side = Math.min(cw, ch), row = [list.shift()!];
    while (list.length && worst([...row, list[0]], side) <= worst(row, side)) row.push(list.shift()!);
    const thick = row.reduce((a, r) => a + r.area, 0) / side;
    let at = 0;
    for (const r of row) { const len = r.area / thick; out.push(cw >= ch ? { item: r.item, x, y: y + at, w: thick, h: len } : { item: r.item, x: x + at, y, w: len, h: thick }); at += len; }
    if (cw >= ch) { x += thick; cw -= thick; } else { y += thick; ch -= thick; }
  }
  return out;
}
