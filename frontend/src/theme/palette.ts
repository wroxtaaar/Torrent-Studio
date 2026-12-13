export type Palette = 'midnight' | 'cinema' | 'violet';

export const PALETTES: Array<{ id: Palette; label: string; hint: string; swatch: [string, string] }> = [
  { id: 'midnight', label: 'Midnight', hint: 'Navy and cyan', swatch: ['#020617', '#22d3ee'] },
  { id: 'cinema', label: 'Cinema', hint: 'Black and red', swatch: ['#060607', '#ee3b3b'] },
  { id: 'violet', label: 'Violet', hint: 'Black and purple', swatch: ['#08070d', '#8b5cf6'] },
];

const KEY = 'torrent_studio_palette';

export function savedPalette(): Palette {
  try {
    const value = window.localStorage.getItem(KEY);
    if (value === 'cinema' || value === 'violet' || value === 'midnight') return value;
  } catch { /* storage can be unavailable (private window); fall back to the default */ }
  return 'midnight';
}

/** Sets the palette on <html> (the CSS in index.css does the rest) and remembers it for next time. */
export function applyPalette(palette: Palette, remember = true): void {
  const root = document.documentElement;
  if (palette === 'midnight') root.removeAttribute('data-palette');
  else root.setAttribute('data-palette', palette);
  const meta = document.querySelector('meta[name="theme-color"]');
  const colour = PALETTES.find(item => item.id === palette)?.swatch[0] || '#020617';
  if (meta) meta.setAttribute('content', colour);
  if (!remember) return;
  try { window.localStorage.setItem(KEY, palette); } catch { /* ignore */ }
}
