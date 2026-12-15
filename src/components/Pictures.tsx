'use client';

// BT-111: pictures in a bet's Pre / Live / Post description. Ctrl+V with a picture on the clipboard, or dropping a
// file, adds it under the text; small thumbnails show wherever the description is shown; a click opens one full size
// over the page (Esc or a click closes it); an × on hover removes it (undo puts it back).

import { useEffect, useState, type ClipboardEvent, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import { imageFiles } from '@/lib/pictures';

export interface Thumb {
  key: string;
  src: string;
  width: number;
  height: number;
  /** Not saved yet (the bet form holds it until Save). */
  pending?: boolean;
  onRemove(): void;
}

/** Paste and drop handlers that take image files. A paste that also carries text still pastes its text. */
export function pictureInput(onFiles: (files: File[]) => void) {
  return {
    onPaste(e: ClipboardEvent) {
      const files = imageFiles(e.clipboardData?.items);
      if (!files.length) return;
      if (!e.clipboardData.getData('text/plain')) e.preventDefault();
      onFiles(files);
    },
    onDragOver(e: DragEvent) {
      if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) e.preventDefault();
    },
    onDrop(e: DragEvent) {
      const files = imageFiles(e.dataTransfer?.files);
      if (!files.length) return;
      e.preventDefault();
      onFiles(files);
    },
  };
}

/** Marks what a click inside of does not count as "a click away" for the description row. */
export const KEEP_NOTES = 'data-keep-notes';

/** One picture full size over the page; Esc or a click closes it. */
function Viewer({ thumb, onClose }: { thumb: Thumb; onClose(): void }) {
  useEffect(() => {
    // before anything else on the page: Esc here closes the picture only, never the notes or the form under it
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  return createPortal(
    <div
      {...{ [KEEP_NOTES]: '' }}
      role="dialog"
      aria-modal="true"
      aria-label="Picture"
      className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-black/85 p-4"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      data-testid="picture-viewer"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture by its own address, not a static asset */}
      <img src={thumb.src} alt="Picture, full size" width={thumb.width} height={thumb.height} className="max-h-[92vh] max-w-[94vw] rounded object-contain shadow-2xl" style={{ height: 'auto', width: 'auto' }} />
    </div>,
    document.body,
  );
}

/** The thumbnails of one description box. Nothing when it has none. */
export function PictureStrip({ thumbs, label }: { thumbs: Thumb[]; label: string }) {
  const [open, setOpen] = useState<Thumb | null>(null);
  if (!thumbs.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1.5" data-testid="picture-strip" aria-label={`${label} pictures`}>
      {thumbs.map((t, i) => (
        <div key={t.key} className="group relative" data-testid="picture-thumb" data-pending={t.pending || undefined}>
          <button
            type="button"
            className="block overflow-hidden rounded border border-zinc-700 bg-zinc-950 hover:border-sky-400"
            title="Open full size"
            aria-label={`Open ${label} picture ${i + 1}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(t);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a stored picture by its own address */}
            <img src={t.src} alt="" loading="lazy" width={t.width} height={t.height} className="h-16 w-auto max-w-32 object-cover" />
          </button>
          <button
            type="button"
            className="absolute -right-1.5 -top-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-zinc-800 text-[11px] leading-none text-zinc-200 ring-1 ring-zinc-600 hover:bg-red-600 hover:text-white group-hover:flex focus:flex"
            title="Remove this picture"
            aria-label={`Remove ${label} picture ${i + 1}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              t.onRemove();
            }}
            data-testid="picture-remove"
          >
            ×
          </button>
        </div>
      ))}
      {open && <Viewer thumb={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
