'use client';
import { useEffect, useRef, useState } from 'react';
import { ACCENTS } from '@/lib/settings';
/** Choose a logo, trim its edges and see it as the header will show it. The server checks the file again. */
export function LogoInput({ name, accent = 'teal' }: { name: string; accent?: string }) {
  const [url, setUrl] = useState<string>();
  const [crop, setCrop] = useState({ left: 0, right: 0, top: 0, bottom: 0 });
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const w = 1 - (crop.left + crop.right) / 100, h = 1 - (crop.top + crop.bottom) / 100;
  useEffect(() => {
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      const c = canvas.current; if (!c) return;
      const sw = img.naturalWidth * w, sh = img.naturalHeight * h, k = Math.min(1, 300 / sw, 120 / sh);
      c.width = Math.max(1, sw * k); c.height = Math.max(1, sh * k);
      c.getContext('2d')!.drawImage(img, (img.naturalWidth * crop.left) / 100, (img.naturalHeight * crop.top) / 100, sw, sh, 0, 0, c.width, c.height);
    };
    img.onerror = () => setError('This file is not a readable image.');
    img.src = url;
  }, [url, crop, w, h]);
  return (
    <div className="grid gap-3">
      <input ref={input} type="file" name="logo" accept="image/png,image/jpeg,image/webp" aria-label="College logo" onChange={(e) => {
        const f = e.target.files?.[0];
        setError(''); setCrop({ left: 0, right: 0, top: 0, bottom: 0 });
        if (!f) return setUrl(undefined);
        if (f.size > 2 * 1024 * 1024) { setError('The logo must be 2 MB or smaller.'); e.target.value = ''; return setUrl(undefined); }
        setUrl(URL.createObjectURL(f));
      }} />
      <small className="hint">PNG, JPG or WebP, up to 2 MB. Without a logo we show the college initials.</small>
      {error && <p className="note note-bad">{error}</p>}
      {url && <>
        <div className="flex items-center gap-3 rounded p-3 text-white" style={{ background: ACCENTS[accent as keyof typeof ACCENTS] }}><span className="inline-flex h-11 items-center rounded-[4px] bg-white p-0.5"><canvas ref={canvas} className="h-full w-auto" /></span><span className="font-semibold">{name || 'Your college'}</span></div>
        <fieldset className="grid grid-cols-2 gap-x-4 gap-y-2"><legend className="mb-1 font-semibold">Trim the edges</legend>
          {(['left', 'right', 'top', 'bottom'] as const).map((s) => <label key={s} className="grid text-sm capitalize">{s}<input type="range" min={0} max={45} value={crop[s]} onChange={(e) => setCrop({ ...crop, [s]: Number(e.target.value) })} /></label>)}
        </fieldset>
        <input type="hidden" name="crop_left" value={crop.left / 100} /><input type="hidden" name="crop_top" value={crop.top / 100} /><input type="hidden" name="crop_width" value={w} /><input type="hidden" name="crop_height" value={h} />
      </>}
    </div>
  );
}
