import type { ReactNode } from 'react';

/** Around a long form in a window: a field reached with Tab never stops under its FormBar. */
export const FORM_WINDOW = 'fixed inset-0 z-40 flex items-start justify-center overflow-y-auto scroll-pb-28 bg-black/70 p-4 pt-10';

/**
 * BT-182: the last line of a form in FORM_WINDOW (its card has p-5): the buttons, and what they answer, held at the
 * bottom of the window while the fields scroll under them. The bar is sticky, not a box that scrolls inside: a
 * suggestion list must be free to hang out of a short form. `-bottom-4` takes up the window's own p-4.
 */
export function FormBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-4 z-20 -mx-5 -mb-5 space-y-2 rounded-b-xl border-t border-zinc-800 bg-zinc-950 px-5 py-3" data-testid="form-bar">
      {children}
    </div>
  );
}
