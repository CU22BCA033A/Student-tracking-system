import sharp from 'sharp';
export const MAX_LOGO = 2 * 1024 * 1024;
/** Reads the real file type, trims empty edges and makes the two sizes used. Throws a readable message. */
export async function processLogo(input: Buffer, crop?: { left: number; top: number; width: number; height: number }) {
  if (input.length > MAX_LOGO) throw new Error('The logo must be 2 MB or smaller.');
  let img = sharp(input, { limitInputPixels: 40_000_000 });
  const meta = await img.metadata().catch(() => { throw new Error('This file is not a readable image.'); });
  if (!['png', 'jpeg', 'webp'].includes(meta.format ?? '')) throw new Error('Use a PNG, JPG or WebP file.');
  img = img.rotate();
  if (crop) {
    const { info } = await img.clone().toBuffer({ resolveWithObject: true });
    const left = Math.min(info.width - 1, Math.max(0, Math.round(crop.left * info.width))), top = Math.min(info.height - 1, Math.max(0, Math.round(crop.top * info.height)));
    img = sharp(await img.toBuffer()).extract({ left, top, width: Math.max(1, Math.min(info.width - left, Math.round(crop.width * info.width))), height: Math.max(1, Math.min(info.height - top, Math.round(crop.height * info.height))) });
  }
  const base = await img.toBuffer();
  return {
    full: await sharp(base).resize({ width: 640, height: 320, fit: 'inside', withoutEnlargement: true }).webp({ quality: 90 }).toBuffer(),
    icon: await sharp(base).resize({ width: 64, height: 64, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer(),
  };
}
