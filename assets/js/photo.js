// Pick a photo, shrink it to <=1600px on the long side, re-encode as JPEG, upload, return the storage path.
import { ApiError, uploadPhoto } from './api.js?v=6';

const MAX_SIDE = 1600;
const QUALITY = 0.82;

// Returns { source, width, height, release } or throws.
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close && bmp.close() };
    } catch { /* fall through to <img> decode */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new ApiError('bad_image', 0);
  }
}

export async function pickResizeUpload(file) {
  if (!file) throw new ApiError('bad_image', 0);
  const img = await decode(file);
  try {
    if (!img.width || !img.height) throw new ApiError('bad_image', 0);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const hgt = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG has no alpha: flatten transparent PNGs onto white
    ctx.fillRect(0, 0, w, hgt);
    ctx.drawImage(img.source, 0, 0, w, hgt);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (!blob) throw new ApiError('bad_image', 0);
    const path = `${crypto.randomUUID()}.jpg`;
    return await uploadPhoto(path, blob);
  } finally {
    img.release();
  }
}
