import type { Product } from '../types';

// Match the selected photo locally against loaded listing thumbnails.
// Cross-origin or undecoded images may be unavailable to canvas.
function sample(image: HTMLImageElement): Uint8ClampedArray | null {
  if (!image.complete || !image.naturalWidth) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 12;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(image, 0, 0, 12, 12);
    return ctx.getImageData(0, 0, 12, 12).data;
  } catch {
    return null;
  }
}

export function closestCategory(query: Uint8ClampedArray, candidates: [string, Uint8ClampedArray][]) {
  const scores = new Map<string, number>();
  for (const [category, pixels] of candidates) {
    if (!pixels.length || pixels.length !== query.length) continue;
    let delta = 0;
    for (let i = 0; i < query.length; i++) {
      if (i % 4 !== 3) delta += Math.abs(query[i] - pixels[i]);
    }
    const difference = delta / (query.length * 0.75);
    scores.set(category, Math.min(scores.get(category) ?? Infinity, difference));
  }
  const [best, second] = [...scores.entries()].sort((a, b) => a[1] - b[1]);
  // Require a close, unambiguous match. Other photos need manual confirmation.
  if (!best || best[1] > 32 || (second && second[1] - best[1] < 8)) return null;
  return best[0];
}

export function suggestCategory(photo: HTMLImageElement, products: Product[]) {
  const query = sample(photo);
  if (!query) return null;
  const samples: [string, Uint8ClampedArray][] = [];
  const seen = new Set<string>();
  for (const image of Array.from(document.images)) {
    const url = image.getAttribute('src');
    if (!url || seen.has(url) || image === photo) continue;
    const matches = products.filter((product) => product.image === url);
    if (!matches.length) continue;
    const pixels = sample(image);
    if (pixels) {
      seen.add(url);
      for (const item of matches) samples.push([item.category, pixels]);
    }
  }
  return closestCategory(query, samples);
}
