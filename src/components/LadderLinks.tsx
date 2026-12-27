// A ladder's two links, always side by side: "Board" (BT-245), its own board on the gauntlet whiteboard and the main
// one, and "Chat" (BT-263), its messages in SelfChat, to ramble on while the games are on. Playing or over.

import { ladderBoardUrl } from '@/lib/dayLinks';
import { rambleLadderUrl } from '@/lib/ramble';

const LINK = 'whitespace-nowrap rounded font-semibold hover:bg-indigo-600/30';

/** `tight`: both within 16px of height, for the gap under a day's card. */
export function LadderLinks({ id, tight, className = '' }: { id: string; tight?: boolean; className?: string }) {
  const out = { target: '_blank', rel: 'noopener noreferrer', onClick: (e: { stopPropagation(): void }) => e.stopPropagation() };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 ${className}`} data-testid="ladder-links">
      <a {...out} className={`${LINK} border border-indigo-400/60 px-1.5 text-indigo-200 ${tight ? 'text-[11px] leading-[14px]' : 'py-0.5 text-xs'}`} href={ladderBoardUrl(id)} title="This ladder's board on the whiteboard" data-testid="ladder-board">
        Board
      </a>
      <a {...out} className={`${LINK} px-1 text-[11px] text-zinc-400 hover:text-indigo-200 ${tight ? 'leading-[14px]' : 'leading-4'}`} href={rambleLadderUrl(id)} title="This ladder's messages in SelfChat" data-testid="ladder-chat">
        Chat
      </a>
    </span>
  );
}
