import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette as PaletteIcon } from 'lucide-react';
import { PALETTES, applyPalette, savedPalette, type Palette } from '../theme/palette.ts';

/** A small button that opens the colour themes. The choice is applied at once and remembered in this browser. */
export const PalettePicker: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Palette>(() => savedPalette());
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: PointerEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(value => !value)} aria-haspopup="true" aria-expanded={open} title="Colour theme"
        className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-400 transition tap-target flex items-center justify-center border border-slate-800">
        <PaletteIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      </button>
      {open && (
        <div role="menu" aria-label="Colour theme" className="fade-up absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-slate-700 bg-slate-900 p-1.5 shadow-2xl">
          {PALETTES.map(item => (
            <button key={item.id} type="button" role="menuitemradio" aria-checked={current === item.id}
              onClick={() => { applyPalette(item.id); setCurrent(item.id); setOpen(false); }}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-slate-800">
              <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-slate-600" style={{ background: item.swatch[0] }}>
                <span className="absolute inset-y-0 right-0 w-1/2" style={{ background: item.swatch[1] }} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-100">{item.label}</span>
                <span className="block text-[11px] text-slate-400">{item.hint}</span>
              </span>
              {current === item.id && <Check className="h-4 w-4 text-cyan-400" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
