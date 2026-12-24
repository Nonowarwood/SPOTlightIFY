// Picks a header colour from a cover, the way Spotify tints a page from its
// artwork. i.scdn.co serves covers with `Access-Control-Allow-Origin: *`, so
// the image can be read back from a canvas.

const cache = new Map<string, Promise<string | null>>();
/** Colours already worked out, to use without waiting a frame. */
const known = new Map<string, string>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

async function compute(url: string): Promise<string | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  // Weighted average that favours saturated, mid-light pixels, so a cover
  // that is mostly white or black still yields its accent colour.
  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [, s, l] = rgbToHsl(data[i]!, data[i + 1]!, data[i + 2]!);
    const w = 0.05 + s * (1 - Math.abs(l - 0.5) * 2);
    r += data[i]! * w; g += data[i + 1]! * w; b += data[i + 2]! * w; total += w;
  }
  const [h, s] = rgbToHsl(r / total, g / total, b / total);
  // Clamp to a dark, readable band: white text always stays legible on it.
  return `hsl(${Math.round(h)} ${Math.round(Math.min(s, 0.7) * 100)}% 32%)`;
}

export function coverColor(url: string | null | undefined): Promise<string | null> {
  if (!url) return Promise.resolve(null);
  if (!cache.has(url)) {
    const color = compute(url);
    color.then((c) => c && known.set(url, c));
    cache.set(url, color);
  }
  return cache.get(url)!;
}

export const knownColor = (url: string | null | undefined): string | undefined => (url ? known.get(url) : undefined);
